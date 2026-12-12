// dkwasm — Darkith WebAssembly/WASI launcher (Tier 2, native). wazero, pure Go, WASI preview1.
// Usage: libwazero.so [--jit] [--dir HOST[:GUEST]]... [--env K=V]... MODULE.wasm [ARGS...]
// The default engine is wazero's INTERPRETER: it needs no executable anonymous memory, so Android's
// policy cannot block it. --jit selects the compiler engine (faster; device-dependent, untested).
package main

import (
	"context"
	"fmt"
	"os"
	"strings"

	"github.com/tetratelabs/wazero"
	"github.com/tetratelabs/wazero/imports/wasi_snapshot_preview1"
	"github.com/tetratelabs/wazero/sys"
)

func main() {
	args := os.Args[1:]
	jit := false
	var dirs, envs []string
	for len(args) > 0 && strings.HasPrefix(args[0], "--") {
		switch args[0] {
		case "--jit":
			jit = true
			args = args[1:]
		case "--version":
			fmt.Println("darkith-wasm (wazero " + "v1.10.1" + ", WASI preview1)")
			return
		case "--dir":
			if len(args) < 2 {
				fmt.Fprintln(os.Stderr, "libwazero: --dir needs HOST[:GUEST]")
				os.Exit(2)
			}
			dirs = append(dirs, args[1])
			args = args[2:]
		case "--env":
			if len(args) < 2 {
				fmt.Fprintln(os.Stderr, "libwazero: --env needs K=V")
				os.Exit(2)
			}
			envs = append(envs, args[1])
			args = args[2:]
		default:
			fmt.Fprintf(os.Stderr, "libwazero: unknown flag %s\n", args[0])
			os.Exit(2)
		}
	}
	if len(args) < 1 {
		fmt.Fprintln(os.Stderr, "usage: libwazero [--jit] [--dir HOST[:GUEST]] [--env K=V] MODULE.wasm [ARGS...]")
		os.Exit(2)
	}
	wasm, err := os.ReadFile(args[0])
	if err != nil {
		fmt.Fprintf(os.Stderr, "libwazero: %v\n", err)
		os.Exit(2)
	}
	ctx := context.Background()
	cfg := wazero.NewRuntimeConfigInterpreter()
	if jit {
		cfg = wazero.NewRuntimeConfigCompiler()
	}
	rt := wazero.NewRuntimeWithConfig(ctx, cfg)
	defer rt.Close(ctx)
	wasi_snapshot_preview1.MustInstantiate(ctx, rt)
	fsc := wazero.NewFSConfig()
	for _, d := range dirs {
		host, guest := d, d
		if i := strings.Index(d, ":"); i >= 0 {
			host, guest = d[:i], d[i+1:]
		}
		fsc = fsc.WithDirMount(host, guest)
	}
	mc := wazero.NewModuleConfig().WithStdin(os.Stdin).WithStdout(os.Stdout).WithStderr(os.Stderr).
		WithFSConfig(fsc).WithArgs(append([]string{args[0]}, args[1:]...)...).WithSysWalltime().WithSysNanotime().WithSysNanosleep()
	for _, e := range envs {
		if i := strings.Index(e, "="); i > 0 {
			mc = mc.WithEnv(e[:i], e[i+1:])
		}
	}
	_, err = rt.InstantiateWithConfig(ctx, wasm, mc)
	if err != nil {
		if ee, ok := err.(*sys.ExitError); ok {
			os.Exit(int(ee.ExitCode()))
		}
		fmt.Fprintf(os.Stderr, "libwazero: %v\n", err)
		os.Exit(1)
	}
}
