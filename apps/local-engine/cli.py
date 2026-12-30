"""CLI entrypoint for Erlang Shen Local Engine (`python cli.py serve|health`)."""
import argparse
import json
import uvicorn
from app.main import health


def main():
    parser = argparse.ArgumentParser(prog="erlangshen-engine")
    sub = parser.add_subparsers(dest="cmd", required=True)
    serve_p = sub.add_parser("serve", help="Start local media & ASR HTTP daemon")
    serve_p.add_argument("--host", default="127.0.0.1")
    serve_p.add_argument("--port", type=int, default=18920)
    sub.add_parser("health", help="Print local engine health and FFmpeg availability")

    args = parser.parse_args()
    if args.cmd == "health":
        print(json.dumps(health(), indent=2))
    elif args.cmd == "serve":
        uvicorn.run("app.main:app", host=args.host, port=args.port)


if __name__ == "__main__":
    main()
