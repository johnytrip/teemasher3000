TeeMasher 3000: the UI, as transparent PNGs

Everything is at iPhone scale: a full screen is 1170 x 2532 pixels
(390 x 844 points at 3x). Any piece dropped onto a screen is already the right size.

01-kit-pieces      The raw pixel-art pieces the game is built from, clean, with no
                   text and no shadow. One pixel of the art = 9 image pixels.
                   Panels, plates, buttons, bubbles and tags stretch in the game:
                   their corners stay as they are and the middle grows (9-slice).
                   Pixelmator: scale with "Nearest Neighbour" to keep them sharp.
02-controls        Every control as the game shows it, with its text and its soft
                   shadow, one per file, by screen: top buttons, strip, speech bubbles,
                   cards, review, after-order, tour, loading.
03-overlays        Full-screen layers that sit on top of everything: the film grain and
                   scan lines, and the screen's rounded corners.
04-screens         Every screen as seen, background and all. Good to draw on.
05-screens-ui-only The same screens, with only the controls (no room, no Dr Gonzo).
                   Lay one over a background from 06 to rebuild a screen in layers.
06-backgrounds     The three scenes (room, casino, tents), empty and with him, and the
                   still pictures shown while the game loads.
07-my-mockups      For your edited mockups.

Not exported: the Front/Back button in the review (it only shows on a tee with a
back; its icon is 01-kit-pieces/icons/rotate.png) and the save-your-codes card.
Fonts: Press Start 2P (titles, buttons) and VT323 (other text).
