package main

import (
	"fmt"
	"image"
	"image/color"
	"image/png"
	"log"
	"os"
)

func main() {
	sizes := []int{16, 48, 128}

	if err := os.MkdirAll("icons", 0755); err != nil {
		log.Fatal("Failed to create icons directory:", err)
	}

	for _, size := range sizes {
		// Create a new image with the given size
		img := image.NewRGBA(image.Rect(0, 0, size, size))

		// Fill with a simple color (blue)
		for x := 0; x < size; x++ {
			for y := 0; y < size; y++ {
				img.Set(x, y, color.RGBA{0, 102, 204, 255})
			}
		}

		// Save the image
		filename := fmt.Sprintf("icons/icon%d.png", size)
		f, err := os.Create(filename)
		if err != nil {
			log.Fatal("Failed to create file:", err)
		}

		if err := png.Encode(f, img); err != nil {
			f.Close()
			log.Fatal("Failed to encode PNG:", err)
		}

		f.Close()
		fmt.Printf("Created icon: %s\n", filename)
	}
}
