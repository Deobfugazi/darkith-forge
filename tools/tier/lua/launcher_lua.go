// dklua — Darkith Lua launcher (Tier 1, native). Lua 5.1 semantics via gopher-lua (pure Go).
// Usage: liblua.so [-e CODE] [FILE|-] [ARGS...]
package main

import (
	"fmt"
	"io"
	"os"

	lua "github.com/yuin/gopher-lua"
)

func main() {
	args := os.Args[1:]
	L := lua.NewState()
	defer L.Close()
	var src, name string
	rest := []string{}
	switch {
	case len(args) >= 2 && args[0] == "-e":
		src, name, rest = args[1], "=(eval)", args[2:]
	case len(args) >= 1 && args[0] == "--version":
		fmt.Println("darkith-lua (gopher-lua, Lua 5.1)")
		return
	case len(args) >= 1 && args[0] != "-":
		b, err := os.ReadFile(args[0])
		if err != nil {
			fmt.Fprintf(os.Stderr, "liblua: %v\n", err)
			os.Exit(2)
		}
		src, name, rest = string(b), args[0], args[1:]
	default:
		b, _ := io.ReadAll(os.Stdin)
		src, name = string(b), "=stdin"
		if len(args) > 1 {
			rest = args[1:]
		}
	}
	tbl := L.NewTable()
	tbl.RawSetInt(0, lua.LString(name))
	for i, a := range rest {
		tbl.RawSetInt(i+1, lua.LString(a))
	}
	L.SetGlobal("arg", tbl)
	fn, err := L.Load(stringsReader(src), name)
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
	L.Push(fn)
	if err := L.PCall(0, lua.MultRet, nil); err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
}

type sr struct {
	s string
	i int
}

func (r *sr) Read(p []byte) (int, error) {
	if r.i >= len(r.s) {
		return 0, io.EOF
	}
	n := copy(p, r.s[r.i:])
	r.i += n
	return n, nil
}
func stringsReader(s string) io.Reader { return &sr{s: s} }
