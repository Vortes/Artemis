#ifndef ARTEMIS_SCANNER_H
#define ARTEMIS_SCANNER_H

#include "types.h"
#include "workqueue.h"
#include <sys/types.h>

// Set the root device ID. Directories on a different device will be skipped
// to prevent cross-volume inode collisions (like `du -x`).
void scanner_set_root_dev(dev_t dev);

// Scan a single directory using getattrlistbulk.
// Appends ScanRecords into ts's arena. Returns discovered subdirectory
// WorkItems (path + fileid) via out_subdirs. Returns number of subdirs found.
//
// dir_fileid: the ATTR_CMN_FILEID of this directory as reported by getattrlistbulk
//             when its *parent* was scanned. Used as parent_inode for all entries.
//             This avoids the APFS firmlink mismatch between fstat and getattrlistbulk.
int scan_directory(ThreadState* ts, const char* path, uint64_t dir_fileid,
                   WorkItem* out_subdirs, int max_subdirs);

#endif // ARTEMIS_SCANNER_H
