// dkjs — Darkith JavaScript launcher (Tier 1, native). ECMAScript via goja + a Node-flavoured core
// (require, console, process, buffer, url, util, timers) via goja_nodejs. NOT Node.js: no fs/net/child_process.
// Usage: libgoja.so [-e CODE] [FILE|-] [ARGS...]      exit status: script's process.exit() / 1 on uncaught error.
package main

import (
	"fmt"
	"io"
	"os"

	"github.com/dop251/goja"
	"github.com/dop251/goja_nodejs/buffer"
	"github.com/dop251/goja_nodejs/console"
	"github.com/dop251/goja_nodejs/eventloop"
	"github.com/dop251/goja_nodejs/require"
	"github.com/dop251/goja_nodejs/url"
)

// A small console/inspect that prints objects the way a person expects ({a:1} not [object Object]).
const prelude = `(function(g){
  function ins(v, d){
    if (typeof v === "string") return d ? JSON.stringify(v) : v;
    if (v === null || v === undefined || typeof v === "number" || typeof v === "boolean") return String(v);
    if (typeof v === "bigint") return v + "n";
    if (typeof v === "symbol") return v.toString();
    if (typeof v === "function") return "[Function: " + (v.name || "anonymous") + "]";
    if (v instanceof Error) return v.stack || String(v);
    if (d > 4) return "[Object]";
    try {
      if (Array.isArray(v)) return "[ " + v.map(function(x){return ins(x,(d||0)+1)}).join(", ") + " ]";
      if (v instanceof Map) return "Map(" + v.size + ") {" + Array.from(v).map(function(e){return " "+ins(e[0],1)+" => "+ins(e[1],(d||0)+1)}).join(",") + " }";
      if (v instanceof Set) return "Set(" + v.size + ") {" + Array.from(v).map(function(e){return " "+ins(e,(d||0)+1)}).join(",") + " }";
      var k = Object.keys(v);
      return k.length ? "{ " + k.map(function(x){return x+": "+ins(v[x],(d||0)+1)}).join(", ") + " }" : "{}";
    } catch (e) { return String(v); }
  }
  function fmt(a){ return a.map(function(x){return ins(x,0)}).join(" "); }
  g.console.log = g.console.info = g.console.debug = function(){ process.stdout.write(fmt([].slice.call(arguments)) + "\n"); };
  g.console.warn = g.console.error = function(){ process.stderr.write(fmt([].slice.call(arguments)) + "\n"); };
})(globalThis);`

// plainPrinter: console.* without Go's log timestamp prefix; log/info/debug -> stdout, warn/error -> stderr.
type plainPrinter struct{}

func (plainPrinter) Log(s string)   { fmt.Fprintln(os.Stdout, s) }
func (plainPrinter) Warn(s string)  { fmt.Fprintln(os.Stderr, s) }
func (plainPrinter) Error(s string) { fmt.Fprintln(os.Stderr, s) }

func main() {
	args := os.Args[1:]
	var src, name string
	rest := []string{}
	switch {
	case len(args) >= 2 && args[0] == "-e":
		src, name, rest = args[1], "[eval]", args[2:]
	case len(args) >= 1 && args[0] == "--version":
		fmt.Println("darkith-js (goja)")
		return
	case len(args) >= 1 && args[0] != "-":
		b, err := os.ReadFile(args[0])
		if err != nil {
			fmt.Fprintf(os.Stderr, "libgoja: %v\n", err)
			os.Exit(2)
		}
		src, name, rest = string(b), args[0], args[1:]
	default:
		b, _ := io.ReadAll(os.Stdin)
		src, name = string(b), "[stdin]"
		if len(args) > 1 {
			rest = args[1:]
		}
	}
	exit := 0
	loop := eventloop.NewEventLoop()
	loop.Run(func(vm *goja.Runtime) {
		reg := new(require.Registry)
		reg.RegisterNativeModule(console.ModuleName, console.RequireWithPrinter(plainPrinter{}))
		reg.Enable(vm)
		console.Enable(vm)
		buffer.Enable(vm)
		url.Enable(vm)
		argv := append([]string{"libgoja", name}, rest...)
		proc := vm.NewObject()
		_ = proc.Set("argv", argv)
		_ = proc.Set("platform", "android")
		env := vm.NewObject()
		for _, kv := range os.Environ() {
			for i := 0; i < len(kv); i++ {
				if kv[i] == '=' {
					_ = env.Set(kv[:i], kv[i+1:])
					break
				}
			}
		}
		_ = proc.Set("env", env)
		for _, st := range []struct {
			name string
			f    *os.File
		}{{"stdout", os.Stdout}, {"stderr", os.Stderr}} {
			f := st.f
			o := vm.NewObject()
			_ = o.Set("write", func(call goja.FunctionCall) goja.Value {
				if len(call.Arguments) > 0 {
					fmt.Fprint(f, call.Arguments[0].String())
				}
				return goja.Undefined()
			})
			_ = proc.Set(st.name, o)
		}
		_ = proc.Set("exit", func(call goja.FunctionCall) goja.Value {
			code := 0
			if len(call.Arguments) > 0 {
				code = int(call.Arguments[0].ToInteger())
			}
			os.Stdout.Sync()
			os.Exit(code)
			return goja.Undefined()
		})
		_ = vm.Set("process", proc)
		_ = vm.Set("print", func(call goja.FunctionCall) goja.Value {
			for i, a := range call.Arguments {
				if i > 0 {
					fmt.Print(" ")
				}
				fmt.Print(a.String())
			}
			fmt.Println()
			return goja.Undefined()
		})
		if _, err := vm.RunScript("prelude", prelude); err != nil {
			fmt.Fprintln(os.Stderr, err)
		}
		if _, err := vm.RunScript(name, src); err != nil {
			fmt.Fprintln(os.Stderr, err)
			exit = 1
		}
	})
	os.Exit(exit)
}
