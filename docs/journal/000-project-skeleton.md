# 000: Project skeleton

## Goal

An empty TypeScript API with a /health endpoint, under Git, pushed to GitHub.

## What I did

1. Installed Git and Node LTS on Windows.
2. Fixed the corporate proxy certificate error for npm.
3. Created the project, installed fastify, typescript, tsx.
4. Added the /health route and checked it with curl.exe.

## Problems and fixes

- npm error UNABLE_TO_GET_ISSUER_CERT_LOCALLY: NODE_EXTRA_CA_CERTS pointed to a missing file.
  Fix: exported the proxy certificate chain from Windows to C:\certs\corp-root-ca.pem
  and pointed NODE_EXTRA_CA_CERTS to it.
- npm run dev showed nothing: src/server.ts was empty (not saved).
  Fix: pasted the code, saved, and turned on Auto Save in VS Code.

## What I learned

- (your words)
- (your words)
- (your words)
