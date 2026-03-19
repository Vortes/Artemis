#ifndef ARTEMIS_JSON_H
#define ARTEMIS_JSON_H

#include <stdio.h>

// Write a JSON-escaped string INCLUDING surrounding quotes to fp.
// Handles: \", \\, \n, \r, \t, and control chars < 0x20 as \uXXXX.
void json_write_string(FILE* fp, const char* s);

// Check printf return for EPIPE. Returns -1 if EPIPE, 0 otherwise.
int json_printf_check(int ret);

#endif // ARTEMIS_JSON_H
