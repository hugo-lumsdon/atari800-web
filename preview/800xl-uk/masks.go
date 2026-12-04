// Command masks selects only near-white background connected to a source
// photograph's outer frame. It writes alpha masks, never edited photographs.
// Interior highlights (including the metal console keys) remain enclosed by
// the equipment and are not selected. Hand-traced SVG silhouettes also limit
// the selection in index.html. This is a review aid, not a production importer.
package main

import (
	"fmt"
	"image"
	_ "image/jpeg"
	"image/png"
	"os"
)

func main() {
	for _, name := range []string{"atari-800xl", "atari-1050", "atari-cx40"} {
		if err := makeMask(name); err != nil {
			fmt.Fprintln(os.Stderr, err)
			os.Exit(1)
		}
	}
}

func makeMask(name string) error {
	f, err := os.Open("photos/" + name + ".jpg")
	if err != nil {
		return err
	}
	source, _, err := image.Decode(f)
	f.Close()
	if err != nil {
		return err
	}
	bounds := source.Bounds()
	w, h := bounds.Dx(), bounds.Dy()
	selected := make([]bool, w*h)
	queue := make([]int, 0, w*h/2)

	// Flood from the photograph boundary, not from highlights inside hardware.
	visit := func(x, y int) {
		i := y*w + x
		if selected[i] {
			return
		}
		r, g, b, _ := source.At(x+bounds.Min.X, y+bounds.Min.Y).RGBA()
		if r>>8 < 236 || g>>8 < 236 || b>>8 < 236 {
			return
		}
		selected[i] = true
		queue = append(queue, i)
	}
	for x := 0; x < w; x++ {
		visit(x, 0)
		visit(x, h-1)
	}
	for y := 0; y < h; y++ {
		visit(0, y)
		visit(w-1, y)
	}
	for head := 0; head < len(queue); head++ {
		i := queue[head]
		x, y := i%w, i/w
		if x > 0 {
			visit(x-1, y)
		}
		if x+1 < w {
			visit(x+1, y)
		}
		if y > 0 {
			visit(x, y-1)
		}
		if y+1 < h {
			visit(x, y+1)
		}
	}

	mask := image.NewAlpha(image.Rect(0, 0, w, h))
	for i := range mask.Pix {
		if !selected[i] {
			mask.Pix[i] = 255
		}
	}
	out, err := os.Create(name + "-mask.png")
	if err != nil {
		return err
	}
	if err = png.Encode(out, mask); err != nil {
		out.Close()
		return err
	}
	return out.Close()
}
