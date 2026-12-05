#!/bin/bash
# par.sh <root> <listfile> <out>: terrain bench in 4 parallel chunks, totals
R=$1; L=($(cat $2)); N=${#L[@]}; Q=$(( (N+3)/4 )); rm -f $3.*
for c in 0 1 2 3; do node $R/tools/terrain-bench.mjs ${L[@]:$((c*Q)):$Q} 2>&1 | grep "^JSON" | sed 's/^JSON //' > $3.$c & done; wait
cat $3.? | node -e "const a=require('fs').readFileSync(0,'utf8').trim().split('\n').flatMap(l=>JSON.parse(l));let t={},n=0;for(const r of a){for(const k of ['poke','ledge','hang','deck','pillar','underlump','cliff','crease'])t[k]=(t[k]||0)+r[k];if(r.nan+r.cliff+r.hang+r.ledge+r.poke+r.deck+r.underlump+r.pillar)n++}console.log(a.length,'maps',JSON.stringify(t),'with any',n)" | tee $3
