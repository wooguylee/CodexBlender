"""이 PC의 Blender에서 공식 Blender Lab MCP를 원본 변경 없이 실제 호출한다."""
import argparse
import asyncio
import base64
from datetime import datetime
from hashlib import file_digest
from importlib.metadata import version
import json
import os
from pathlib import Path
import shutil
import socket
import struct
import subprocess
import sys
import tempfile

from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "bridge"))
from client import discover_blender


def digest(path):
    with path.open("rb") as stream:
        return file_digest(stream, "sha256").hexdigest()


def png_size(path):
    with path.open("rb") as stream:
        header = stream.read(24)
    if len(header) != 24 or not header.startswith(b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR"):
        raise RuntimeError(f"Expected a PNG: {path}")
    return struct.unpack(">II", header[16:])


async def inspect_blender(client, output, session, thumbnail):
    await client.initialize()
    names = [item.name for item in (await client.list_tools()).tools]
    checked = []

    async def call(tool, **args):
        response = await client.call_tool(tool, args)
        if response.isError:
            raise RuntimeError(f"{tool}: {response.content}")
        data = response.structuredContent
        if data is None:
            data = response.content[0]
        elif "status" in data:
            if data["status"] != "ok" or data["result"].get("status", "ok") != "ok":
                raise RuntimeError(f"{tool}: {data}")
            data = data["result"]
        checked.append(tool)
        return data

    scene = await call("get_objects_summary")
    ui = await call("get_screenshot_of_window_as_json")
    info = await call("execute_blender_code", code=(
        "import bpy\n"
        "s = bpy.context.scene\n"
        "result = dict(version=bpy.app.version_string, scene=s.name, objects=len(s.objects), "
        "engine=s.render.engine, dirty=bpy.data.is_dirty, "
        "format=s.render.image_settings.file_format)"
    ))
    if info["scene"] != scene["scene_name"] or info["scene"] != ui["scene"]:
        raise RuntimeError("Scene mismatch")
    if camera := scene["camera_object"]:
        detail = await call("get_object_detail_summary", name=camera)
        if detail["type"] != "CAMERA":
            raise RuntimeError("Unexpected camera type")
    docs = await call("get_python_api_docs", identifier="bpy.types.Camera")
    if not docs["found"]:
        raise RuntimeError("Missing Camera API documentation")
    image = await call("get_screenshot_of_area_as_image", area_ui_type="VIEW_3D")
    (output / "viewport.png").write_bytes(base64.b64decode(image.data, validate=True))
    info["viewport_size"] = png_size(output / "viewport.png")
    if thumbnail:
        if not camera or info["format"] != "PNG":
            raise RuntimeError("Thumbnail test requires a camera and PNG output")
        render = await call("render_thumbnail_to_path", output_path="preview.png")
        preview = Path(render["filepath"]).resolve()
        if not preview.is_relative_to(session):
            raise RuntimeError("Expected a PNG in the temporary session")
        shutil.copyfile(preview, output / "preview.png")
        info["thumbnail_size"] = png_size(output / "preview.png")
    return {**info, "camera": camera, "workspace": ui["workspace"],
            "available": names, "checked": checked}


async def main(thumbnail):
    if version("blender-mcp") != "1.0.3" or Path(sys.prefix).resolve() != ROOT / ".runtime/blender-lab/mcp/.venv":
        raise RuntimeError("Use the project-local Blender Lab v1.0.3 environment. See README.md.")
    source = ROOT / "scenes/current.blend"
    original = digest(source)
    session = Path(tempfile.mkdtemp(prefix="lab-probe-", dir=ROOT / ".runtime"))
    copy = session.with_suffix(".blend")
    output = ROOT / "outputs/blender-lab" / datetime.now().strftime("%Y%m%d-%H%M%S-%f")
    output.mkdir(parents=True)
    with source.open("rb") as src, copy.open("xb") as dst:
        shutil.copyfileobj(src, dst)
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
    target = {"BLENDER_MCP_HOST": "127.0.0.1", "BLENDER_MCP_PORT": str(port)}
    env = {k: v for k, v in os.environ.items() if not k.startswith("BLENDER_USER_")}
    env.update(target, LAB_PROBE_DIR=str(session), BLENDER_USER_RESOURCES=str(session),
               TEMP=str(session), TMP=str(session), TMPDIR=str(session))
    args = [str(discover_blender()), "--factory-startup", "--disable-autoexec", "--online-mode",
            "--no-window-focus", "--window-geometry", "60", "60", "1280", "800", str(copy),
            "--python-exit-code", "1", "--python", str(Path(__file__).with_name("start_probe.py"))]
    with (output / "blender.log").open("wb") as log:
        process = subprocess.Popen(args, env=env, stdout=log, stderr=subprocess.STDOUT)
        try:
            async with asyncio.timeout(90):
                while not (session / "ready").exists():
                    if process.poll() is not None:
                        raise RuntimeError(f"Blender startup failed: {output / 'blender.log'}")
                    await asyncio.sleep(0.2)
                params = StdioServerParameters(command=sys.executable, args=["-I", "-m", "blmcp"], env=target)
                async with stdio_client(params) as streams, ClientSession(*streams) as client:
                    report = await inspect_blender(client, output, session, thumbnail)
        finally:
            (session / "done").touch()
            process.wait(timeout=20)
            if process.returncode or digest(source) != original or digest(copy) != original:
                raise RuntimeError("Check Blender log and file hashes")
            copy.unlink()
            (session / "quit.blend").unlink(missing_ok=True)
    report.update(ok=True, mcp_version=version("blender-mcp"), source_unchanged=True, probe_closed=True)
    result = json.dumps(report, indent=2, ensure_ascii=False)
    (output / "result.json").write_text(result, encoding="utf-8")
    print(output, result, sep="\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--thumbnail", action="store_true", help="카메라 PNG도 검사. 원본 해상도로 렌더될 수 있음")
    asyncio.run(main(parser.parse_args().thumbnail))
