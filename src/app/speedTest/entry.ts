/**
 * Where the speed test build starts (scripts/build-apk.sh --speed-test). A normal build starts at
 * index.ts, which imports nothing from this folder, so it carries none of the made-up tasks.
 * `install` comes first: index.ts opens the store as soon as it runs.
 */
import './install';
import '../../../index';
