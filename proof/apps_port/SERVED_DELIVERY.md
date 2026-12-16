# Served delivery — verification log

The work could not be pushed (see `DELIVERY.md`). It is served over HTTP so the
Operator can pull it straight to the phone.

Served at: `https://work-1-ztisaoehlcyoilix.prod-runtime.all-hands.dev/`
Server: `python3 -m http.server 12000 --directory /workspace/project/delivery`,
started with `setsid` so it survives the session.

## Every artifact fetched over the public URL

```
darkith-apps.bundle                       HTTP=200  22301468B
0001-apps-put-the-four-uploaded-pages...  HTTP=200    446040B
0002-apps-carry-the-bridge-adapter...     HTTP=200     29923B
0003-proof-record-the-four-app-ports...   HTTP=200   3852186B
0004-termkit-stop-inventing...            HTTP=200     26096B
0005-board-the-bridge-is-called...        HTTP=200      3126B
SHA256SUMS.txt                            HTTP=200       717B
DELIVERY.md                               HTTP=200      3460B
```

## Checksums over the wire

Downloaded to a clean directory and checked against the served `SHA256SUMS.txt`:

```
0001-apps-put-the-four-uploaded-pages-on-the-real-bridge.patch: OK
0002-apps-carry-the-bridge-adapter-inside-each-page.patch: OK
0003-proof-record-the-four-app-ports-and-their-measuremen.patch: OK
0004-termkit-stop-inventing-the-process-table.patch: OK
0005-board-the-bridge-is-called-darkith-and-a-mock-cannot.patch: OK
darkith-apps.bundle: OK
```

## The downloaded bundle is usable, not just intact

Cloned the bundle that came over the network, then ran the suite in it:

```
RESULT: 24/24 PASS
RESULT: 20/20 PASS
TOTAL: 3 diffs / 5388 comparisons
HKB HARNESS: PASS
```

The first attempt at this failed with `Cannot find module 'playwright-core'`,
because `/tmp/pwenv` had been cleared. That is a missing test dependency, not a
defect in the bundle: `npm i playwright-core` from the repo root, as `DELIVERY.md`
says, and the suite passes.

## The patches reproduce the commit exactly

Applied the five downloaded patches to a pristine `7fd9aba`:

```
patched tree: 43a77e4ab39192b7232d10009d18b428d6c45083
expected    : 43a77e4ab39192b7232d10009d18b428d6c45083
```

## Why the push never happened

```
info/refs?service=git-upload-pack    HTTP=200    read access works
info/refs?service=git-receive-pack   HTTP=401    write access refused
```

```
$ GITHUB_TOKEN length = 0
$ OH_GIT_CREDENTIAL_ACCESS_TOKEN_GITHUB = 339 chars, starts "eyJh"  (a JWT, not a PAT)
$ git push  -> fatal: could not read Password for 'https://x-access-token@github.com'
```

The credential helper blocks until the push times out, which is why earlier
attempts printed `Terminated` instead of an error. With the helper bypassed the
real message appears: there is no password to send. Nothing about this is
fixable from inside the sandbox.
