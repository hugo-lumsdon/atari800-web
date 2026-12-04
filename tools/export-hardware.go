// Export the calibrated photographs without requiring an image-processing SDK.
// Source files and attribution stay in artwork; the browser gets bounded JPEGs.
package main

import (
	"encoding/json"
	"fmt"
	"image"
	"image/color"
	"image/jpeg"
	_ "image/png"
	"math"
	"os"
	"path/filepath"
)

func check(err error) {
	if err != nil {
		panic(err)
	}
}
func writeJSON(path string, value any) {
	b, err := json.MarshalIndent(value, "", "  ")
	check(err)
	check(os.WriteFile(path, append(b, '\n'), 0644))
}
func exportImage(src, dst string) {
	inputInfo, err := os.Stat(src)
	check(err)
	if outputInfo, err := os.Stat(dst); err == nil && !outputInfo.ModTime().Before(inputInfo.ModTime()) {
		return
	}
	f, err := os.Open(src)
	check(err)
	img, _, err := image.Decode(f)
	check(err)
	check(f.Close())
	bounds := img.Bounds()
	scale := math.Min(1, 2400/float64(max(bounds.Dx(), bounds.Dy())))
	w, h := int(math.Round(float64(bounds.Dx())*scale)), int(math.Round(float64(bounds.Dy())*scale))
	out := image.NewRGBA(image.Rect(0, 0, w, h))
	// Bilinear sampling keeps fine legends readable without introducing ringing.
	for y := 0; y < h; y++ {
		for x := 0; x < w; x++ {
			sx, sy := (float64(x)+.5)/scale-.5, (float64(y)+.5)/scale-.5
			ix, iy := int(math.Floor(sx)), int(math.Floor(sy))
			tx, ty := sx-float64(ix), sy-float64(iy)
			var rgb [3]float64
			for dy := 0; dy < 2; dy++ {
				for dx := 0; dx < 2; dx++ {
					r, g, b, _ := img.At(bounds.Min.X+max(0, min(bounds.Dx()-1, ix+dx)), bounds.Min.Y+max(0, min(bounds.Dy()-1, iy+dy))).RGBA()
					wx, wy := 1-tx, 1-ty
					if dx == 1 {
						wx = tx
					}
					if dy == 1 {
						wy = ty
					}
					rgb[0] += float64(r>>8) * wx * wy
					rgb[1] += float64(g>>8) * wx * wy
					rgb[2] += float64(b>>8) * wx * wy
				}
			}
			out.SetRGBA(x, y, color.RGBA{uint8(math.Round(rgb[0])), uint8(math.Round(rgb[1])), uint8(math.Round(rgb[2])), 255})
		}
	}
	f, err = os.Create(dst)
	check(err)
	check(jpeg.Encode(f, out, &jpeg.Options{Quality: 94}))
	check(f.Close())
}
func main() {
	raw, err := os.ReadFile("artwork/separation/review.json")
	check(err)
	var inventory map[string]any
	check(json.Unmarshal(raw, &inventory))
	sources := inventory["sources"].(map[string]any)
	for id, value := range sources {
		source := value.(map[string]any)
		file := source["file"].(string)
		dst := "hardware/photos/" + id + ".jpg"
		exportImage(filepath.Join("artwork/separation", file), filepath.Join("web", dst))
		source["file"] = "./" + dst
	}
	for id, value := range inventory["scenes"].(map[string]any) {
		scene := value.(map[string]any)
		fill := scene["fill"].(map[string]any)
		dst := "hardware/photos/room-" + id + ".jpg"
		exportImage(filepath.Join("artwork/separation", fill["file"].(string)), filepath.Join("web", dst))
		fill["file"] = "./" + dst
	}
	writeJSON("web/hardware/scenes.json", inventory)
	atlas, err := os.ReadFile("artwork/separation/key-atlas.json")
	check(err)
	check(os.WriteFile("web/hardware/key-atlas.json", atlas, 0644))
	fmt.Println("Exported shared real hardware photographs and all 12 scene placements")
}
