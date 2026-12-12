module darkith/tier

go 1.23.0

require (
	github.com/dop251/goja v0.0.0-20260603125802-cfe4039cb6d7
	github.com/dop251/goja_nodejs v0.0.0-20260918173711-b481721df8a2
	github.com/tetratelabs/wazero v1.10.1
	github.com/yuin/gopher-lua v1.1.1
)

require (
	github.com/dlclark/regexp2 v1.11.4 // indirect
	github.com/dop251/base64dec v0.0.0-20231022112746-c6c9f9a96217 // indirect
	github.com/go-sourcemap/sourcemap v2.1.4+incompatible // indirect
	github.com/google/pprof v0.0.0-20240727154555-813a5fbdbec8 // indirect
	golang.org/x/net v0.27.0 // indirect
	golang.org/x/text v0.16.0 // indirect
)

// golang.org (vanity import host) is not reachable from every build environment; the code is the same
// repositories mirrored on GitHub, pinned by tag.
replace golang.org/x/text => github.com/golang/text v0.3.8

replace golang.org/x/sys => github.com/golang/sys v0.28.0

replace golang.org/x/net => github.com/golang/net v0.27.0
