#include "delete.h"
#include "json.h"

#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <errno.h>
#include <signal.h>
#include <unistd.h>
#include <dirent.h>
#include <time.h>
#include <sys/stat.h>
#include <sys/param.h>
#include <stdint.h>

// ---------------------------------------------------------------------------
// SIGINT handling
// ---------------------------------------------------------------------------
static volatile sig_atomic_t g_interrupted = 0;
static volatile sig_atomic_t g_interrupt_count = 0;

static void sigint_handler(int sig) {
    (void)sig;
    g_interrupt_count++;
    g_interrupted = 1;
    if (g_interrupt_count >= 2) _exit(1);
}

// ---------------------------------------------------------------------------
// EPIPE check helper
// ---------------------------------------------------------------------------
static int check_output(int ret) {
    if (ret < 0 && errno == EPIPE) return -1;
    return 0;
}

// ---------------------------------------------------------------------------
// Stdin reader — read newline-delimited paths from stdin
// ---------------------------------------------------------------------------
static int read_paths(char*** out_paths, int* out_count) {
    char** paths = NULL;
    int count = 0;
    int capacity = 0;
    char buf[PATH_MAX + 2]; // room for newline + NUL

    while (fgets(buf, sizeof(buf), stdin) != NULL) {
        // Strip trailing newline
        size_t len = strlen(buf);
        if (len > 0 && buf[len - 1] == '\n') {
            buf[--len] = '\0';
        }
        // Also strip trailing CR
        if (len > 0 && buf[len - 1] == '\r') {
            buf[--len] = '\0';
        }

        // Skip empty lines
        if (len == 0) continue;

        // Skip lines longer than PATH_MAX
        if (len >= PATH_MAX) continue;

        // Grow array if needed
        if (count >= capacity) {
            int new_cap = capacity == 0 ? 64 : capacity * 2;
            char** new_paths = realloc(paths, (size_t)new_cap * sizeof(char*));
            if (!new_paths) {
                fprintf(stderr, "delete: out of memory\n");
                for (int i = 0; i < count; i++) free(paths[i]);
                free(paths);
                return -1;
            }
            paths = new_paths;
            capacity = new_cap;
        }

        paths[count] = strdup(buf);
        if (!paths[count]) {
            fprintf(stderr, "delete: out of memory\n");
            for (int i = 0; i < count; i++) free(paths[i]);
            free(paths);
            return -1;
        }
        count++;
    }

    *out_paths = paths;
    *out_count = count;
    return 0;
}

// ---------------------------------------------------------------------------
// Heartbeat helper — emit heartbeat if >= 100ms since last
// ---------------------------------------------------------------------------
static int emit_heartbeat(const char* current_path, struct timespec* last_heartbeat) {
    struct timespec now;
    clock_gettime(CLOCK_MONOTONIC, &now);

    int64_t elapsed_ns = (now.tv_sec - last_heartbeat->tv_sec) * 1000000000LL
                       + (now.tv_nsec - last_heartbeat->tv_nsec);

    if (elapsed_ns >= 100000000LL) { // 100ms
        int ret = printf("{\"type\":\"heartbeat\",\"current_path\":");
        if (check_output(ret) < 0) return -1;
        json_write_string(stdout, current_path);
        ret = printf("}\n");
        if (check_output(ret) < 0) return -1;
        fflush(stdout);
        *last_heartbeat = now;
    }
    return 0;
}

// ---------------------------------------------------------------------------
// Recursive directory delete
// ---------------------------------------------------------------------------
static int64_t delete_directory_recursive(const char* path, dev_t parent_dev,
                                          struct timespec* last_heartbeat,
                                          int current, int total)
{
    DIR* dir = opendir(path);
    if (!dir) {
        int err = errno;
        fprintf(stderr, "delete: opendir failed: %s: %s\n", path, strerror(err));
        
        // Notify TUI of internal failure
        printf("{\"type\":\"delete_skipped\",\"path\":");
        json_write_string(stdout, path);
        printf(",\"reason\":\"opendir_failed\",\"errno\":%d,\"message\":", err);
        json_write_string(stdout, strerror(err));
        printf(",\"current\":%d,\"total\":%d}\n", current, total);
        fflush(stdout);

        return 0; // non-fatal, treat as 0 freed
    }

    int64_t freed = 0;
    struct dirent* entry;

    while ((entry = readdir(dir)) != NULL) {
        if (g_interrupted) break;

        // Skip . and ..
        if (entry->d_name[0] == '.') {
            if (entry->d_name[1] == '\0') continue;
            if (entry->d_name[1] == '.' && entry->d_name[2] == '\0') continue;
        }

        // Build full path
        char child_path[PATH_MAX];
        int n = snprintf(child_path, sizeof(child_path), "%s/%s", path, entry->d_name);
        if (n < 0 || (size_t)n >= sizeof(child_path)) continue; // path too long, skip

        struct stat st;
        if (lstat(child_path, &st) != 0) {
            int err = errno;
            fprintf(stderr, "delete: lstat failed: %s: %s\n", child_path, strerror(err));

            printf("{\"type\":\"delete_skipped\",\"path\":");
            json_write_string(stdout, child_path);
            printf(",\"reason\":\"lstat_failed\",\"errno\":%d,\"message\":", err);
            json_write_string(stdout, strerror(err));
            printf(",\"current\":%d,\"total\":%d}\n", current, total);
            fflush(stdout);

            continue;
        }

        if (S_ISDIR(st.st_mode)) {
            // Mount point guard
            if (st.st_dev != parent_dev) {
                fprintf(stderr, "delete: skipping mount point: %s\n", child_path);

                printf("{\"type\":\"delete_skipped\",\"path\":");
                json_write_string(stdout, child_path);
                printf(",\"reason\":\"is_mount_point\",\"errno\":0,\"message\":\"Skipping cross-device mount point\",");
                printf("\"current\":%d,\"total\":%d}\n", current, total);
                fflush(stdout);

                continue;
            }
            int64_t sub = delete_directory_recursive(child_path, parent_dev, last_heartbeat, current, total);
            if (sub < 0) { closedir(dir); return -1; } // EPIPE
            freed += sub;
        } else if (S_ISREG(st.st_mode)) {
            int64_t file_freed = (st.st_nlink == 1) ? (int64_t)st.st_blocks * 512 : 0;
            if (unlink(child_path) == 0) {
                freed += file_freed;
            } else {
                int err = errno;
                fprintf(stderr, "delete: unlink failed: %s: %s\n", child_path, strerror(err));

                printf("{\"type\":\"delete_skipped\",\"path\":");
                json_write_string(stdout, child_path);
                printf(",\"reason\":\"unlink_failed\",\"errno\":%d,\"message\":", err);
                json_write_string(stdout, strerror(err));
                printf(",\"current\":%d,\"total\":%d}\n", current, total);
                fflush(stdout);
            }
        } else if (S_ISLNK(st.st_mode)) {
            if (unlink(child_path) != 0) {
                int err = errno;
                fprintf(stderr, "delete: unlink symlink failed: %s: %s\n", child_path, strerror(err));

                printf("{\"type\":\"delete_skipped\",\"path\":");
                json_write_string(stdout, child_path);
                printf(",\"reason\":\"unlink_failed\",\"errno\":%d,\"message\":", err);
                json_write_string(stdout, strerror(err));
                printf(",\"current\":%d,\"total\":%d}\n", current, total);
                fflush(stdout);
            }
            // freed += 0 for symlinks
        } else {
            // Other types (devices, sockets, etc.) — just unlink
            if (unlink(child_path) != 0) {
                int err = errno;
                fprintf(stderr, "delete: unlink failed: %s: %s\n", child_path, strerror(err));

                printf("{\"type\":\"delete_skipped\",\"path\":");
                json_write_string(stdout, child_path);
                printf(",\"reason\":\"unlink_failed\",\"errno\":%d,\"message\":", err);
                json_write_string(stdout, strerror(err));
                printf(",\"current\":%d,\"total\":%d}\n", current, total);
                fflush(stdout);
            }
        }

        // Heartbeat
        if (emit_heartbeat(child_path, last_heartbeat) < 0) {
            closedir(dir);
            return -1; // EPIPE
        }
    }

    closedir(dir);

    // Remove the directory itself
    struct stat dir_st;
    int64_t dir_size = 0;
    if (lstat(path, &dir_st) == 0) {
        dir_size = (int64_t)dir_st.st_blocks * 512;
    }
    if (rmdir(path) == 0) {
        freed += dir_size;
    } else {
        int err = errno;
        fprintf(stderr, "delete: rmdir failed: %s: %s\n", path, strerror(err));

        printf("{\"type\":\"delete_skipped\",\"path\":");
        json_write_string(stdout, path);
        printf(",\"reason\":\"rmdir_failed\",\"errno\":%d,\"message\":", err);
        json_write_string(stdout, strerror(err));
        printf(",\"current\":%d,\"total\":%d}\n", current, total);
        fflush(stdout);
    }

    return freed;
}

// ---------------------------------------------------------------------------
// delete_run — main entry point
// ---------------------------------------------------------------------------
int delete_run(const char* scan_root) {
    // Ignore SIGPIPE so we can detect it via errno
    signal(SIGPIPE, SIG_IGN);

    // Install SIGINT handler
    struct sigaction sa;
    memset(&sa, 0, sizeof(sa));
    sa.sa_handler = sigint_handler;
    sigaction(SIGINT, &sa, NULL);

    // Read paths from stdin
    char** paths = NULL;
    int count = 0;
    if (read_paths(&paths, &count) < 0) return 1;

    int total = count;
    int deleted = 0, skipped = 0;
    uint64_t total_freed = 0;

    size_t root_len = strlen(scan_root);

    struct timespec last_heartbeat;
    clock_gettime(CLOCK_MONOTONIC, &last_heartbeat);

    for (int i = 0; i < count; i++) {
        if (g_interrupted) break;

        const char* path = paths[i];
        int current = i + 1; // 1-indexed

        // Validate path prefix
        if (strncmp(path, scan_root, root_len) != 0 ||
            (path[root_len] != '/' && path[root_len] != '\0')) {
            // Path outside scan root
            int ret = printf("{\"type\":\"delete_skipped\",\"path\":");
            if (check_output(ret) < 0) break;
            json_write_string(stdout, path);
            ret = printf(",\"reason\":\"path_outside_scan_root\"}\n");
            if (check_output(ret) < 0) break;
            fflush(stdout);
            skipped++;
            continue;
        }

        // lstat the path
        struct stat st;
        if (lstat(path, &st) != 0) {
            const char* reason;
            int err = errno;
            if (err == ENOENT) {
                reason = "already_deleted";
            } else if (err == EACCES || err == EPERM) {
                reason = "permission_denied";
            } else {
                reason = "io_error";
            }

            int ret = printf("{\"type\":\"delete_skipped\",\"path\":");
            if (check_output(ret) < 0) break;
            json_write_string(stdout, path);
            ret = printf(",\"reason\":\"%s\",\"errno\":%d,\"message\":", reason, err);
            if (check_output(ret) < 0) break;
            json_write_string(stdout, strerror(err));
            ret = printf("}\n");
            if (check_output(ret) < 0) break;
            fflush(stdout);
            skipped++;
            continue;
        }

        int64_t freed = 0;
        int ok = 0;
        int err = 0;

        if (S_ISREG(st.st_mode)) {
            freed = (st.st_nlink == 1) ? (int64_t)st.st_blocks * 512 : 0;
            if (unlink(path) == 0) {
                ok = 1;
            } else {
                err = errno;
                fprintf(stderr, "delete: unlink failed: %s: %s\n", path, strerror(err));
            }
        } else if (S_ISDIR(st.st_mode)) {
            int64_t result = delete_directory_recursive(path, st.st_dev, &last_heartbeat, current, total);
            if (result < 0) break; // EPIPE
            freed = result;
            ok = 1; // directory processing is best-effort, count as deleted
        }
 else if (S_ISLNK(st.st_mode)) {
            freed = 0;
            if (unlink(path) == 0) {
                ok = 1;
            } else {
                err = errno;
                fprintf(stderr, "delete: unlink symlink failed: %s: %s\n", path, strerror(err));
            }
        } else {
            // Other file types — try unlink
            if (unlink(path) == 0) {
                ok = 1;
            } else {
                err = errno;
                fprintf(stderr, "delete: unlink failed: %s: %s\n", path, strerror(err));
            }
        }

        if (ok) {
            total_freed += (uint64_t)freed;
            deleted++;

            int ret = printf("{\"type\":\"delete_progress\",\"current\":%d,\"total\":%d,\"path\":",
                             current, total);
            if (check_output(ret) < 0) break;
            json_write_string(stdout, path);
            ret = printf(",\"freed\":%lld}\n", (long long)freed);
            if (check_output(ret) < 0) break;
            fflush(stdout);
        } else {
            skipped++;

            int ret = printf("{\"type\":\"delete_skipped\",\"path\":");
            if (check_output(ret) < 0) break;
            json_write_string(stdout, path);
            ret = printf(",\"reason\":\"io_error\",\"errno\":%d,\"message\":", err);
            if (check_output(ret) < 0) break;
            json_write_string(stdout, strerror(err));
            ret = printf("}\n");
            if (check_output(ret) < 0) break;
            fflush(stdout);
        }
    }

    // Handle remaining paths as skipped if interrupted or EPIPE break
    skipped += (count - (deleted + skipped));

    // Emit delete_done
    printf("{\"type\":\"delete_done\",\"totalFreed\":%llu,\"deleted\":%d,\"skipped\":%d}\n",
           (unsigned long long)total_freed, deleted, skipped);
    fflush(stdout);

    // Cleanup
    for (int i = 0; i < count; i++) free(paths[i]);
    free(paths);

    return 0;
}
