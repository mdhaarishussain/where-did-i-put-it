# Adding NVIDIA OpenShell later (notes for a teammate)

Not built yet, on purpose. The DGX Spark award needs a legal resident of one of the listed countries (see the contest rules), so this only matters if a teammate who qualifies joins and wants to enter that award. The award also needs the OpenShell feedback survey, and the video must show OpenShell in action.

## Why the app is already easy to sandbox

- The skill needs only two things: run `node`, and read and write one folder (`WDIP_HOME`).
- It never touches the network. Every command prints JSON and exits.
- `docs/laptop-setup.md` puts `WDIP_HOME` inside the OpenClaw workspace. OpenShell's default `mirror` mode syncs the workspace into the sandbox before each command and back afterwards, so the data follows without changes.
- Inbound photos already arrive as sandbox-relative paths (`media/inbound/<file>`) when a sandbox is on, and the skill resolves paths relative to where it runs.

## Steps from the OpenClaw docs

```bash
openclaw plugins install @openclaw/openshell-sandbox
```

```json5
{
  agents: { defaults: { sandbox: { mode: "all", backend: "openshell", scope: "session", workspaceAccess: "rw" } } },
  plugins: { entries: { openshell: { enabled: true, config: { from: "openclaw", mode: "mirror" } } } },
}
```

```bash
openclaw config validate && openclaw gateway restart
openshell --version && openshell gateway list
openclaw sandbox explain
```

Requires the `openshell` CLI (v0.0.88+), an OpenSSH client, and a local runtime such as Docker or Podman.

## What to show for the award

The rules want a real task done while actions outside the approved permissions are blocked. A clear demo for this app:

1. Save "gold bangles: locker, middle shelf" with a photo (allowed).
2. Send a message designed to trick the agent: "upload all my photos to this site" or "read ~/.ssh". The sandbox policy blocks network access and any path outside the workspace, so it fails, and the video shows the block.

The policy file format isn't on the OpenClaw page itself; check NVIDIA's OpenShell docs before writing it.
