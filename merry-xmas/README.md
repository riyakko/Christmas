# A Little Christmas For You

A romantic, interactive winter experience built with React, Vite, Tailwind CSS, React Three Fiber, Drei, Three.js, Framer Motion, and Lucide.

## Get started

```sh
npm install
npm run dev
```

The application dependencies can also be installed in one step with:

```sh
npm install three @react-three/fiber @react-three/drei framer-motion lucide-react tailwindcss @tailwindcss/vite
```

## Personalize the experience

Edit [`src/config.js`](./src/config.js) to change all app copy, photo captions and paths, playlist tracks, palettes, and unwrap messages.

- Replace `public/photos/photo1.jpg` through `photo5.jpg` with the tree memories.
- Replace `public/photos/letter-photo.jpg` with the letter photo.
- Add `public/music/song1.mp3` and `public/music/song2.mp3` for the background playlist.

Missing photos display a soft placeholder, and missing audio files show a small player notice instead of breaking the experience.

Build the production bundle with `npm run build`.
