#!/bin/sh
# Nothing the server writes may be readable by the uids that runs take.
umask 077
exec "$@"
