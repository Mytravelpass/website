Frutiger web fonts go here.

Frutiger is a commercial typeface (Linotype / Monotype). It cannot be included in the app
without a web-font licence. After you buy a web licence (e.g. from fonts.com / myfonts.com),
place these two files in this folder:

  frutiger-bold.woff2    (used for headings)
  frutiger-roman.woff2   (used for smaller headings)

That's all: the app picks them up automatically. Until then, headings use Frutiger if it is
installed on the visitor's device, otherwise "Hind", a free font with a very similar humanist shape.
For the iPhone/Android apps, run `npm run mobile:sync` after adding the files.
