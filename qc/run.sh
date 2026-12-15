#!/bin/bash
# QC loop: mint a throwaway unlimited test key, render frames with the app, diff vs reference.
# Usage: qc/run.sh <outDir> <username> [frames] [settingsJSON]
set -e
KEY=$(cd /app/backend && python make_test_keys.py unlimited 1)
cd /app/qc && PLAYWRIGHT_BROWSERS_PATH=/pw-browsers node capture.cjs "$KEY" "$1" "$2" "$3" "$4" 2>&1 | grep -E "captured|activate|Error" || true
