#!/bin/bash
# Builds Dr Gonzo in Blender, stage by stage, into assets-src/character/.
#   scripts/character/build.sh [first-stage]     stages: body rest clothes shoes head paint props lowpoly lowprops retro retroprops
set -e
cd "$(dirname "$0")/../.."
B=${BLENDER:-/Applications/Blender.app/Contents/MacOS/Blender}
D=assets-src/character
S=scripts/character
run() { rm -f $3; "$B" -b $1 -P $S/$2.py -- $3 2>&1 | grep -E "DONE|HEIGHT|PULLED|LOW |REGION|HOLES|BAKED|SAVED|Error|Traceback|^  File|^[A-Z]+ [0-9]" || true; test -f $3; }
stages="body rest clothes shoes head paint props lowpoly lowprops retro retroprops"
start=${1:-body}
go=0
for st in $stages; do
  [ "$st" = "$start" ] && go=1
  [ $go = 1 ] || continue
  echo "== $st"
  case $st in
    body)    "$B" -b -P $S/body.py -- $D/stage-body.blend 2>&1 | grep -E "BODY|Error|Traceback" || true ;;
    rest)    run $D/stage-body.blend rest $D/stage-rest.blend ;;
    clothes) run $D/stage-rest.blend clothes $D/stage-clothes.blend ;;
    shoes)   run $D/stage-clothes.blend shoes $D/stage-shoes.blend ;;
    head)    run $D/stage-shoes.blend head $D/stage-head.blend ;;
    paint)   run $D/stage-head.blend paint $D/stage-paint.blend ;;
    props)   run $D/stage-paint.blend props_preview $D/stage-preview.blend ;;
    lowpoly) run $D/stage-paint.blend lowpoly $D/stage-lowpoly.blend ;;
    lowprops) run $D/stage-lowpoly.blend props_preview $D/stage-lowpoly-preview.blend ;;
    retro)   rm -f $D/stage-retro.blend; "$B" -b $D/stage-paint.blend -P $S/lowpoly.py -- $D/stage-retro.blend low 2>&1 | grep -E "DONE|LOW |CROTCH|HUNG|Error|Traceback|^  File" || true; test -f $D/stage-retro.blend ;;
    retroprops) run $D/stage-retro.blend props_preview $D/stage-retro-preview.blend ;;
  esac
done
