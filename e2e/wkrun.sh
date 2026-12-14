#!/bin/bash
# runs a WebDriver script against MiniBrowser inside one virtual display
WebKitWebDriver --port=4444 > wd.log 2>&1 &
D=$!
sleep 1
node "$@"
R=$?
kill $D 2>/dev/null; pkill -f MiniBrowser
exit $R
