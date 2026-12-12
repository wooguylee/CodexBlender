"""공식 MCP 호환성 점검용 Blender 복사본에서만 실행한다. 사용자 설정을 저장하지 않는다."""
import os
from pathlib import Path
import sys
import time

import addon_utils
import bpy


ROOT = Path(__file__).resolve().parents[2]
SESSION = Path(os.environ["LAB_PROBE_DIR"]).resolve()
if SESSION.parent != ROOT / ".runtime" or Path(bpy.data.filepath) != SESSION.with_suffix(".blend"):
    raise RuntimeError("Expected a dedicated probe file")

bpy.context.preferences.view.show_splash = False
sys.path.insert(0, str(ROOT / ".runtime/blender-lab/addon"))
addon = addon_utils.enable("blender_mcp_addon", default_set=True)
if addon is None:
    raise RuntimeError("Blender Lab add-on did not load")

prefs = bpy.context.preferences.addons[addon.__name__].preferences
prefs.host = "127.0.0.1"
prefs.port = int(os.environ["BLENDER_MCP_PORT"])
if bpy.ops.blmcp.server_start() != {"FINISHED"}:
    raise RuntimeError("Blender Lab listener did not start")

deadline = time.monotonic() + 120


def finish_probe():
    if time.monotonic() < deadline and not (SESSION / "done").exists():
        return 0.25
    bpy.ops.blmcp.server_stop()
    # 점검 창에서 사용자가 다른 파일을 열거나 직접 편집했다면 창을 유지한다.
    if Path(bpy.data.filepath) == SESSION.with_suffix(".blend") and not bpy.data.is_dirty:
        bpy.ops.wm.quit_blender()
    return None


bpy.app.timers.register(finish_probe, persistent=True)
(SESSION / "ready").touch()
