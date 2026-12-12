"""현재 채팅에 도구가 아직 표시되지 않을 때 같은 브리찌 stdio 서버를 호출한다."""
import argparse
import asyncio
import base64
import json
from pathlib import Path
import sys
import uuid

from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client

ROOT = Path(__file__).resolve().parents[1]


async def invoke(tool, arguments):
    params = StdioServerParameters(command=sys.executable,
                                   args=['-I', '-X', 'utf8', str(ROOT / 'bridge/mcp_server.py')])
    async with stdio_client(params) as streams, ClientSession(*streams) as session:
        await session.initialize()
        if tool == 'list':
            return {'tools': [item.name for item in (await session.list_tools()).tools]}
        reply = await session.call_tool(tool, arguments)
        if reply.isError:
            return {'ok': False, 'error': reply.content[0].text}
        if reply.structuredContent is not None:
            return reply.structuredContent
        image = reply.content[0]
        if image.type != 'image' or image.mimeType != 'image/png':
            raise ValueError('Expected a PNG or structured response')
        path = ROOT / 'outputs/brijji' / (uuid.uuid4().hex + '.png')
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(base64.b64decode(image.data, validate=True))
        return {'ok': True, 'screenshot': str(path)}


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('tool', nargs='?', default='list')
    parser.add_argument('arguments', nargs='?', type=json.loads, default='{}')
    args = parser.parse_args()
    data = asyncio.run(invoke(args.tool, args.arguments))
    print(json.dumps(data, ensure_ascii=False, indent=2))
    sys.exit(1 if data.get('ok') is False else 0)
