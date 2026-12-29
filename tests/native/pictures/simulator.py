"""Finds and starts one simulator: simulator.py find "iPhone Duo" 27.2 < devices.json, or simulator.py boot <udid>

`find` prints the id of the simulator with exactly this name and the SDK's iOS. `boot` gives a fresh Mac
time to get iOS ready, and starts a simulator that stalls once more. Follows the owner's Vayad.
"""
import json
import subprocess
import sys

# The first start on a fresh machine can take minutes while iOS sorts its data.
READY_SECONDS = 450


def find(devices, name, sdk):
    """Some runtimes end with a model, such as -iPhone19-1 for the iPhone Duo. The plain one comes first."""
    wanted = "com.apple.CoreSimulator.SimRuntime.iOS-" + sdk.replace(".", "-")
    for runtime in sorted(key for key in devices if key == wanted or key.startswith(wanted + "-")):
        for device in devices[runtime]:
            if device["isAvailable"] and device["name"] == name:
                return device["udid"]
    raise SystemExit(f"There is no simulator named {name} with iOS {sdk} on this Mac.")


def run(command, timeout):
    subprocess.run(command, check=True, timeout=timeout)


def boot(udid, runner=run):
    for attempt in (1, 2):
        try:
            # -b also starts one that is off.
            return runner(["xcrun", "simctl", "bootstatus", udid, "-b"], READY_SECONDS)
        except subprocess.TimeoutExpired:
            if attempt == 2:
                raise
            print("::warning::The simulator stalled while starting. Starting it once more.", flush=True)
            runner(["xcrun", "simctl", "shutdown", udid], 90)


if __name__ == "__main__":
    if sys.argv[1:2] == ["find"] and len(sys.argv) == 4:
        print(find(json.load(sys.stdin)["devices"], *sys.argv[2:]))
    elif sys.argv[1:2] == ["boot"] and len(sys.argv) == 3:
        boot(sys.argv[2])
    else:
        raise SystemExit(__doc__)
