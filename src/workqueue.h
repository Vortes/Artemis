#ifndef ARTEMIS_WORKQUEUE_H
#define ARTEMIS_WORKQUEUE_H

#include <pthread.h>
#include <stdatomic.h>
#include <stdbool.h>
#include <stdint.h>

// A work item carries both the directory path and the getattrlistbulk FILEID
// (inode) of that directory. Using the FILEID instead of fstat's st_ino avoids
// mismatches on APFS firmlinked / mounted directories.
typedef struct {
    const char* path;
    uint64_t    fileid;
} WorkItem;

typedef struct {
    WorkItem*       items;         // dynamic array of work items
    int             count;
    int             capacity;
    pthread_mutex_t mutex;
    pthread_cond_t  cond;
    atomic_int      active_threads;
    bool            shutdown;
} WorkQueue;

// Initialize work queue with initial capacity.
void wq_init(WorkQueue* wq, int initial_capacity);

// Push a single work item. Thread-safe.
void wq_push(WorkQueue* wq, WorkItem item);

// Push a batch of work items. More efficient (single lock acquisition).
void wq_push_batch(WorkQueue* wq, const WorkItem* items, int count);

// Pop a work item to scan. Blocks if queue is empty and work is still in progress.
// Returns false when termination is detected (queue empty AND active_threads==0).
bool wq_pop(WorkQueue* wq, WorkItem* out_item);

// Get current queue size (for starvation detection). Thread-safe.
int  wq_size(WorkQueue* wq);

// Destroy work queue resources.
void wq_destroy(WorkQueue* wq);

#endif // ARTEMIS_WORKQUEUE_H
