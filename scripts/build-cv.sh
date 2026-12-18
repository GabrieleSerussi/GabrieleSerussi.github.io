#!/bin/sh
# Builds the CV PDF from src/data/cv.yaml:  npm run cv
# Writes cv/cv.tex (committed: the build checks the PDF against it) and public/cv.pdf.
# Needs pdflatex from TeX Live 2023 or later.
# The phone number goes into the PDF only, from cv/phone.local (one line, never committed). The
# web page, /cv.md, /cv.json and cv/cv.tex never contain it.
set -e
cd "$(dirname "$0")/.."
command -v pdflatex >/dev/null || { echo "pdflatex not found: install TeX Live 2023 or later (BasicTeX on a Mac)."; exit 1; }

echo "Building the site (staging) to get the CV source..."
npx astro build >/dev/null
cp dist/cv.tex cv/cv.tex

out="$(mktemp -d)"
cp cv/cv.tex "$out/cv.tex"
phone="$(head -n 1 cv/phone.local 2>/dev/null | tr -d '\r' || true)"
if [ -n "$phone" ]; then
  # After the email line of the header.
  PHONE="$phone" perl -0pi -e 's/(\\textbf\{Email:\}[^\n]*\n)/$1\\textbf{Phone:} $ENV{PHONE}.\\\\\n/' "$out/cv.tex"
  grep -q 'textbf{Phone:}' "$out/cv.tex" || { echo "Could not add the phone number."; exit 1; }
else
  echo "Note: cv/phone.local is missing, so the PDF has no phone number."
fi

# three passes: the tags that make the PDF readable by screen readers need them to settle
for pass in 1 2 3; do
  pdflatex -interaction=nonstopmode -halt-on-error -output-directory "$out" "$out/cv.tex" >/dev/null \
    || { grep -A5 '^!' "$out/cv.log"; exit 1; }
done
cp "$out/cv.pdf" public/cv.pdf
rm -rf "$out"
echo "Wrote cv/cv.tex and public/cv.pdf."
