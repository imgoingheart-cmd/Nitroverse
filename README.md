# Nitroverse Demo — Stage 776

## Nitroverse Demo — Stage 776
- Profiling only: menu FPS TEST measures normal, half-res, no shadow pass, no HUD. Restores after. No FPS change yet.

## Nitroverse Demo — Stage 775
- New Year gifts on roads ($27 each) replace Christmas pickups. Christmas button shows only if a reward is unclaimed. FPS box moved.

## Nitroverse Demo — Stage 774
- New Year sparks now show all event long while driving, plus a welcome message.

## Nitroverse Demo — Stage 773
- Admin panel tidy-up: smaller buttons and stats, clearer sections, swipeable tabs on phones.

## Nitroverse Demo — Stage 772
- Delivery jobs: menu button, arrow + distance, $150 per drop-off.

## Nitroverse Demo — Stage 771
- New Year event (Dec 27 - Jan 7): countdown button, one $2,027 gift, fireworks on claim and on Jan 1.
- Christmas HUD text only updates when it changes.

## Nitroverse Demo — Stage 770
- FPS readout shows frame / game / draw milliseconds. No visual or save changes.

## Nitroverse Demo — Stage 769
- ⚡ Stage768 regression (17→11 FPS on Eason's laptop) root-caused + reverted: (1) ped pose-template cache key space 13 chars × 24 phases × 4 tiers = 1,248 vs LRU 112 — measured 1,794 misses / 1,682 evictions in ~460 headless frames (~3.9 pose rebuilds + GPU buffer uploads/frame, bufferData 109KB/frame vs 59KB in 767); pedestrians back to the 767 dynamic path. (2) Per-vertex material tables added vmt+vrm varyings (+7 interpolants on every vertex/fragment); fragment tables restored to the 767 set. Kept from 768: prSky/prAlphaLean lean-shader fix, fragment distance gates, MAX pixel cap 1.2Mpx (fixed, never auto-lowered; slightly softer than 767's 1.5Mpx on >1.2Mpx screens).
- ⚡ Vertex LOD: hero body spline 64×27→44×20, glass canopy 66/34→46/24 density, panel patches ×0.72, template ellipsoids 1.5x→1.15x tessellation, hero wheels 56→48 seg (traffic 36/26→30/22), arch flare 36→24, near tree canopy 8×20→6×16 + cluster ellipsoids seg 11/10→8; traffic/police detail1 spline 28×13→24×11. Smooth normals + same stations/profile: spawn silhouette/glass/lights/leaf cards unchanged in screenshot.
- 🛠️ NV_STAGE corrected 767→769 (768 shipped stuck at 767).
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 768
- ⚡ GPU fragment diet: material tex/rough/metal/gloss tables per-vertex (was branch chains per fragment), reflect/half-vector only on env/spec materials, macro/micro noise + skyline reflection + GGX + flake/sparkle hashes distance-faded/gated, shadow PCF 4-tap only within 240, leaf sway trig only within 1200, MAX pixel cap 1.5M→1.2Mpx (fixed, never auto-lowered). Near detail identical.
- ⚡ Ped pose-template cache: plain walkers quantized 24 phases × LOD tier × character, GPU templates (LRU 112/380k verts); dynamic verts 30,228→8,706 headless. Knockdown/aim/officer extras stay dynamic-exact.
- 🛠️ Fixed _leanVS keepModel bug: prSky/prAlphaLean never compiled (Stage765 sky far-plane was dead); shader log clean, sky/alphaLean now true.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 767
- ⚡ CPU root-cause fix: city rebuilds while driving were the FPS crater — one rebuild chunk + its weld/pack ran unbounded (measured 208-502ms slices). Now hard-sliced to a 2.5ms/frame budget, weld hash is a typed table (3.5x faster, byte-identical), tower yields mid-build, buffers pre-sized. Rebuild CPU -41%, worst slice -85% headless.
- ⚡ Per-frame geometry cheaper: ellipsoid/limb emit unrolled, sqrt normals, pooled template/FX lists, contact-shadow scratch, template bind/uniform caching, cached crash-noise buffer. Same MAX visuals, same geometry counts.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 766
- ⚡ Aggressive FPS: MAX internal resolution capped ~1.5Mpx (was 2.25M) + MSAA off — MAX label/default and near detail unchanged, edges less smooth.
- ⚡ Shadow map 768 + every 3rd frame; far building/foliage/pedestrian/car LOD sooner (near identical, pedestrian knockdown kept); far chunk culling tighter.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 765
- ⚡ Deep FPS: pedestrians were 55k dynamic verts/frame — far/mid ped parts no longer floored to 240 verts each, micro-detail gates tightened (near peds identical, knockdown kept).
- ⚡ Sky renders at the far plane (depth-equal): zero sky shading/blend where the city already covers the pixel; lean-static shader drops dead varyings on city/ground/foliage.
- ⚡ Shadow PCF single-tap beyond 500, micro-normal fade ends 650, traffic detail1 to 360 (police keep 480), tree clusters/blossom/smoke leaner, foliage shadow casters to 800.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 764
- ⚡ FPS: ground+foliage chunks draw in start order so range coalescing merges (spawn draws 354→~190); templates fully behind camera skip main-pass draw (shadows unchanged).
- ⚡ FPS: ellipsoid/limb geometry written directly from scratch grid + cached trig tables — same vertices, ~45% less CPU building pedestrians/props.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 763
- ⚡ Alpha culling: far/behind skidmarks, smoke, fire and impact rings skip build+upload; smoke sort pooled.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 762
- ⚡ Indexed static city/ground/foliage: welded vertices in rebuild slices, chunk ranges draw via index buffer.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 761
- ⚡ Indexed car/wheel/kit templates: identical packed vertices welded (measured 75% fewer template verts shaded), pixel-identical.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 760
- ⚡ Lean shader variants for city/ground/foliage/sky (no deform code on static verts) + removed invisible cloud geometry.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 759
- ⚡ Draw coalescing: contiguous city/ground/foliage/shadow chunk ranges merge into single draws; clouds behind camera culled; zero crash uniforms skipped.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 758
- ⚡ Road chunk split: every road segment (asphalt+curbs+median+markings) culls behind camera — was one always-drawn chunk with all roads.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 757
- 🛠️ Fix Stage755 shadow shader compile (tap declarations restored); far single-tap PCF kept. Never deploy 755/756.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 756
- ⚡ City/ground/foliage chunks behind the camera are culled instead of always drawn; snow leaner.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 755
- ⚡ Shadow/fragment diet: tiny props skip shadow pass, far shadows single-tap, far noise/reflection gates tightened, MAX pixel cap leaner but still above 1080p.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 754
- ⚡ Far pedestrians/props/birds leaner meshes — near MAX detail identical, less per-frame geometry.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 753
- 🚶 Pedestrians no longer vanish before impact: nearest-first selection, stable identity, smooth sidestep, real knockdown tumble + get-up.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 752
- 🎨 Graphics: sun-kissed tree canopies, far skyline lit windows at night, road cat-eye studs after dark — shader-only, no extra verts.
- 🎨 MAX default, Free Roam no score, saves preserved.

## Nitroverse Demo — Stage 751
- ⚡ Fragment diet: micro-normal only asphalt/leaves/paint, shadow PCF without hash/trig, texture/reflection gates tighter, gamma+dither without pow/hash.
- 🎨 MAX default, Free Roam no score, saves preserved.

## Nitroverse Demo — Stage 750
- ⚡ FPS: tiny/far prop meshes leaner (traffic lenses, lamp heads, canopy clusters, thin poles) — smooth normals keep the look, near detail unchanged.
- 🎨 MAX default, Free Roam no score, saves preserved.

## Nitroverse Demo — Stage 749
- ⚡ FPS: lamp/traffic-light tail chunked per intersection — was one always-drawn chunk (~1/3 of drawn city + shadow pass), now culled like blocks. Same geometry.
- 🎨 MAX default, Free Roam no score, saves preserved.

## Nitroverse Demo — Stage 748
- ⚡ FPS: district gates + street furniture are GPU templates (chamfered boxes no longer rebuilt/uploaded per frame at every intersection).
- 🎨 MAX default, Free Roam no score, saves preserved.

## Nitroverse Demo — Stage 747
- ⚡ Fragment diet: micro-normal 6 noise -> 3 noise + hash grain; smoke rounder near / leaner far.
- 🎨 MAX default, Free Roam no score, saves preserved.

## Nitroverse Demo — Stage 746
- ⚡🎄 Christmas gifts + plaza tree are GPU templates: dynamic upload 69k->37k verts/frame in spawn scene.
- 🎨 MAX default, Free Roam no score, saves preserved.

## Nitroverse Demo — Stage 745
- ⚡🎁 Road gifts are GPU template instances (spin+bob via uniforms): dynamic upload -6k verts/frame, shadows kept.
- 🎨 MAX default, Free Roam no score, saves preserved.

## Nitroverse Demo — Stage 744
- ⚡ FPS: uniform/state cache — full uniform set once per program per frame, sampler/texture binds once per program, nearest cop/lamp computed once (was ~5x/frame).
- 🎨 Aerial perspective: distant city cools toward blue like real air before fog.
- 🎨 MAX default, Free Roam no score, saves preserved.

## Nitroverse Demo — Stage 743
- ⚡🎨 Sky/clouds are GPU templates now: zero per-frame sky build/upload (dynamic verts -4.6k), richer 8-band sky gradient, 3-layer sun halo, shaded cloud puffs instanced by rotation.
- 🎨 MAX default, Free Roam no score, saves preserved.

## Nitroverse Demo — Stage 742
- ⚡ FPS: frustum-cull camera forward computed once per frame (was hypot per entity), squared-distance gate.
- 🎨 MAX default, Free Roam no score, saves preserved.

## Nitroverse Demo — Stage 741
- 👑 Ability fix: Q-cycle with a locked Owner Everything selected no longer equips + stamps Shockwave over it (selection kept, cloud-safe).
- 🎨 MAX default, Free Roam no score, saves preserved.

## Nitroverse Demo — Stage 740
- ⚡ FPS: cloud feather discs 28→18 segments (~660 fewer dynamic verts/frame, soft alpha look unchanged).
- 🎨 MAX default, Free Roam no score, saves preserved.

## Nitroverse Demo — Stage 739
- ⚡ FPS: sky dome gradient bands 10→6 (same colours/dither, ~960 fewer dynamic verts rebuilt+uploaded every frame).
- 🎨 MAX default, Free Roam no score, saves preserved.

## Nitroverse Demo — Stage 738
- 💥 Crash realism: heavy front damage leaks a glossy coolant/oil trail on the road behind you (fades over ~20s, capped for FPS).
- 🎨 MAX default, Free Roam no score, saves preserved.

## Nitroverse Demo — Stage 737
- 🏢 Map detail: north faces get real entrances (recess, glass doors, steps, canopy columns) on most buildings — no more doorless glass band.
- 🎨 MAX default, Free Roam no score, saves preserved.

## Nitroverse Demo — Stage 736
- 🗺️ Map detail: sidewalk joints + red/white no-parking curb paint on all four sides of blocks (hash-gated, not every curb striped).
- 🎨 MAX default, Free Roam no score, saves preserved.

## Nitroverse Demo — Stage 735
- 💥 Crash lighting: hazard flashers blink after impacts, hit-side headlight dies/flickers while the other stays steady-dim.
- 🎨 MAX default, Free Roam no score, saves preserved.

## Nitroverse Demo — Stage 734
- 🔧 Server stage sync: /health and account responses now report the real stage (was stuck at 726 in no-space constants).
- 🎨 MAX default, Free Roam no score, saves preserved.

## Nitroverse Demo — Stage 733
- 🗺️ Map finish: north/west window reveals match south/east, tower rooftop kit clears the setback crown, white edge lines break at junctions like real roads.
- 🎨 MAX default, Free Roam no score, saves preserved.

## Nitroverse Demo — Stage 732
- 🎨 Paint/glass/chrome texture, flake and crash streaks are glued to the panels (local-space, no swimming while driving); car doors keep their color, bent paint loses clearcoat, silver paint keeps its form.
- 🎨 MAX default, Free Roam no score, saves preserved.

## Nitroverse Demo — Stage 731
- 💥 Crash overlay sits on the real panels: hood/trunk/door heights from the body (not cabin), Demon X damage aligned to its mesh, window cracks shade as glass, overlays follow fold wrinkles.
- 🎨 MAX default, Free Roam no score, saves preserved.

## Nitroverse Demo — Stage 730
- ⚡ FPS: pedestrian/officer LOD diet (near detail unchanged), building collision stops after one pass with no contact, dead micro-normal octave skipped in shader. Same MAX look up close.
- 🎨 MAX default, Free Roam no score, saves preserved.

## Nitroverse Demo — Stage 729
- 🎁 Brown-box fix: the tan/red blocks on fenders were road/Christmas gift pickups overlapping the car — gifts are smaller/lower and collect from farther out, so they never sit on an undamaged car.
- 🎨 MAX default, Free Roam no score, saves preserved.

## Nitroverse Demo — Stage 728
- 🏎️ Smooth nose/tail/canopy: cap rings shade with blended axial normals (no facet bands), body and glass normals oriented radially so slopes never shade inside-out. Zero extra verts.
- 🎨 MAX default, Free Roam no score, saves preserved.

## Nitroverse Demo — Stage 727
- 🏎️ Real chrome: trim, grille, beltline, exhausts, rims, spokes and brake discs use the mirror-metal material (was paint/tire shading); black body paint keeps its clearcoat instead of turning carbon.
- 🎨 MAX default, Free Roam no score, saves preserved.

## Nitroverse Demo — Stage 726
- 🐛 Fix Stage724 cull-pool typo that threw a frame error (caught in screenshot test) — city/ground/foliage draw clean again.
- 👑 Ability regression retested: Owner Everything fires, 10s cooldown blocks, refire works, selection never switches to Shockwave.
- 🎨 MAX default, Free Roam no score, saves preserved.

## Nitroverse Demo — Stage 725
- 💥 Detached bumpers/hoods/doors now cast contact shadows on the road — wreckage sits grounded, not floating.
- 🗺️ Curb shading where sidewalk meets asphalt (shader, 0 extra verts).
- 🎨 MAX default, Free Roam no score, saves preserved.

## Nitroverse Demo — Stage 724
- ⚡ FPS: city/ground/foliage cull lists pooled (no per-frame array allocs), car template sort key computed once — less GC hitching while driving.
- 🎨 MAX default, Free Roam no score, saves preserved.

## Nitroverse Demo — Stage 723
- 🎨 Paint/glass reflections: varied skyline building heights + lit windows at dusk, Schlick fresnel env on paint — glossier, more realistic cars, same verts.
- 🎨 MAX default, Free Roam no score, saves preserved.

## Nitroverse Demo — Stage 722
- ⚡ AI think split: traffic obstacle scan 120Hz→30/15Hz, police patrol/separation 20Hz, drive physics stays every substep. Crash damage panels beveled.
- 🎨 MAX default, Free Roam no score, saves preserved.

## Nitroverse Demo — Stage 721
- 🏎️ Authored smooth mesh across the roster: every body type (gt/super/suv/lux/wedge/f1) + police kit boxes replaced with curved beveled panels on the spline-loft GPU-template bodies, LOD tiers kept.
- 👑 Demon X palette-scope fix (bobbing blades/halo live again). MAX default, Free Roam no score, saves preserved.

## Nitroverse Demo — Stage 720
- 👑 EASON DEMON X authored smooth mesh: every box replaced with curved beveled panels, DRL/rear-light/door/hood crease arcs, spline loft body + teardrop glass, turbine wheels — GPU-templated, LOD tiers kept.
- 🎅 Santa's Sleigh GPU-templated too. MAX default, Free Roam no score, saves preserved.

## Nitroverse Demo — Stage 719
- 👑 EASON DEMON X + Santa's Sleigh GPU-templated: authored mesh built once on GPU, no per-frame CPU rebuild/upload (bobbing blades + crown halo stay live).
- 🎨 MAX default, Free Roam no score, saves preserved.

## Nitroverse Demo — Stage 718
- 🎨 Material fix: packed city/foliage/car templates were decoding material IDs doubled since Stage 708 (paint/glass/leaves shaded wrong) — correct materials restored, same FPS.
- 🎨 MAX default, Free Roam no score, saves preserved.

## Nitroverse Demo — Stage 717
- ⚡ FPS: shadow PCF unrolled (no per-fragment array/loop on WebGL1), identical 4 taps and shadow look.
- 🎨 MAX default, Free Roam no score, saves preserved.

## Nitroverse Demo — Stage 716
- 👑 EASON DEMON X smoothness: curved multi-station body + teardrop glass canopy lofts, ellipsoid hood/decks/haunches/doors/aero blades/wing, smooth wheel arches, 64-segment hero wheels — less faceting, same identity.
- 🎨 MAX default, Free Roam no score, saves preserved.

## Nitroverse Demo — Stage 715
- 👑 Ability fix: Crown Singularity refires the moment its cooldown ends (leftover FX no longer blocks it), unlock/admin paths never switch your equipped ability back to Shockwave.
- 🎨 MAX default, Free Roam no score, saves preserved.

## Nitroverse Demo — Stage 714
- 🔧 Fixed Stage 709 physics-table init order (spawnTraffic ran before the tables) — caught by headless page-error check, 0 errors again.
- 🎨 MAX default, Free Roam no score, saves preserved.

## Nitroverse Demo — Stage 713
- ⚡ FPS: collision SAT trig computed once per body, no per-call arrays/closures. 🚦 Traffic lights cycle per-intersection instead of citywide unison.
- 🎨 MAX default, Free Roam no score, saves preserved.

## Nitroverse Demo — Stage 712
- 💥 Severe side hits tear doors off (dark cabin cavity stays), hard rear hits rip the spoiler off — parts land on the road, damage persists until heal/respawn.
- 🎨 MAX default, Free Roam no score, saves preserved.

## Nitroverse Demo — Stage 711
- ⚡ FPS: far car wheels (subpixel past 1500u) skip their draw calls, template attribute state cached between draws — near cars identical.
- 🎨 MAX default, Free Roam no score, saves preserved.

## Nitroverse Demo — Stage 710
- 💥 Crash damage persistence hardened: last hit flushes on tab hide/close, heal clears wreck state, big repairs refit detached bumpers/mirrors/hood, AI glass + detached parts repair with their panels.
- 🎨 MAX default, Free Roam no score, saves preserved.

## Nitroverse Demo — Stage 709
- ⚡ FPS: shader locations cached (no ~140 driver lookups/frame), calm-frame collision solver exits after 1 scan instead of 4, physics tables hoisted — same look, smoother frame times.
- 🎨 MAX default, Free Roam no score, saves preserved.

## Nitroverse Demo — Stage 708
- ⚡ FPS: vertex packing — city, foliage and car templates now 20 bytes/vertex instead of 40 (half the GPU fetch), same look.
- 🎨 MAX default, Free Roam no score, saves preserved.

## Nitroverse Demo — Stage 707
- 💥 Crashes: per-pane broken windows with real holes, bumpers/mirrors/hood tear off and land on the road, fold-wrinkle crumpling, damage stays on your car after reload.
- 🎨 MAX default, Free Roam no score, saves preserved.

## Nitroverse Demo — Stage 706
- ⚡ FPS: split shaders — city/ground/cars use a no-discard program (early-z back), foliage keeps its discard look, sky/smoke use a lean alpha program.
- 🎨 MAX default, Free Roam no score, saves preserved.

## Nitroverse Demo — Stage 705
- ⚡ FPS: ground/roads/horizon now chunk-culled and city culling uses the real camera FOV — side/behind city no longer drawn.
- 🎨 MAX default, Free Roam no score, saves preserved.

## Nitroverse Demo — Stage 704
- ⚡ FPS: static city rebuild is time-sliced across frames into a double buffer — no more rebuild hitch while driving.
- 🎨 MAX default, Free Roam no score, saves preserved.

## Nitroverse Demo — Stage 703
- 🏙️ Facades de-striped: bay towers tinted to the building, trim tones vary, tower signs are dark panels with letter blocks.
- ⚡ Shadow pass only draws casters inside the sun frustum.
- 🎨 MAX default, Free Roam no score, saves preserved.

## Nitroverse Demo — Stage 702
- 💥 Crash wheels suffer: hit corner tucks in, toes out and drops; damaged headlights flicker and dim.
- 💥 Hood crease folds, rear-window cracks on rear-end hits, medium hits pop panels and steam sooner.
- 🎨 MAX default, Free Roam no score, saves preserved.

## Nitroverse Demo — Stage 701
- ⚡ FPS: horizon skyline cached in the static city (no per-frame rebuild), quad-wing birds, fragment detail fades with distance under fog.
- 🎨 MAX sharpness unchanged up close; far detail was subpixel.
- 🎨 MAX default, Free Roam no score, saves preserved.

## Nitroverse Demo — Stage 700
- 🏙️ Building variety: storefront/mid-rise/tower mix by block with sky gaps and roofline rhythm — no more uniform tower canyon, collision unchanged.
- 🎨 Ground detail in shader (0 verts): grass mow stripes, concrete joints, asphalt wheel-track polish.
- 🅿️ Parking bays on near blocks citywide.
- 🎨 MAX default, Free Roam no score, saves preserved.

## Nitroverse Demo — Stage 699
- 💥 Crash paint damage in the shader: fold-striped normals, dead clearcoat, desaturated primer + bare-metal streaks where panels bent — pristine cars pixel-identical.
- 💥 Shattered glass milks white; crumpled panels go matte instead of showroom-shiny.
- 🎨 MAX default, Free Roam no score, saves preserved.

## Nitroverse Demo — Stage 698
- ⚡ FPS: prop/tree/pedestrian ellipsoid tessellation capped (smooth normals, same silhouette) — big static + dynamic vertex cut, hero car templates untouched.
- ⚡ Night FPS: lamp glow pools only at nearest intersections, leaner halos.
- 🏙️ Street banners are vertical hanging district banners now; unlit traffic lenses stay dark.
- 🎨 MAX default, Free Roam no score, saves preserved.

## Nitroverse Demo — Stage 697
- ✨ Crash overlays (hood/door/bumpers/glass) now follow body deformation, suspension and roll — no floating parts.
- 💨 Radiator steam from front-end damage on your car and nearby traffic.
- 🎨 MAX default, Free Roam no score, saves preserved.

## Nitroverse Demo — Stage 696
- ⚡ Pileup-proof crash FX: per-pair cooldown + spawn budget, pool never saturates, FPS stays smooth in multi-car crashes.
- ✨ Finer sparks/shards, detached paint-colored body chunks on hard hits, MAX particle cap raised above ULTRA.
- 🎨 MAX default, Free Roam no score, saves preserved.

## Nitroverse Demo — Stage 695
- 🔧 Crash damage stays on the car: exit/re-enter keeps bent panels, equipping another car restores that car's own damage.
- 🔧 Only healing or respawning resets damage now (start-run/god/heart/DEV repair paths centralized).
- 🎨 MAX default, Free Roam no score, saves preserved.

## Nitroverse Demo — Stage 694
- 💥 Corner crashes now damage the correct panels — front-left hit crumples that corner + flank, both sides deform independently.
- 💥 Medium-speed crashes are visibly noticeable: popped hood, drooping bumper, scrape streaks, cracked glass.
- 🎨 MAX default, Free Roam no score, saves preserved.

## Nitroverse Demo — Stage 693
- ✨ Crash FX polish: finer spark streaks + smaller debris shards (less plank-like, same drama).
- 🎨 MAX default, Free Roam no score, saves preserved.

## Nitroverse Demo — Stage 692
- 💥 Crash demo mode (?crash) now starts with clean HUD so impacts/deformation are visible.
- 🎨 MAX default, Free Roam no score, saves preserved.

## Nitroverse Demo — Stage 691
- ⚡ FPS: police livery/lettering/lightbar + tier extras are GPU templates now (no per-frame CPU build/upload); mid-detail car loft leaner, hero MAX car unchanged.
- 🎨 MAX default, Free Roam no score, saves preserved.

## Nitroverse Demo — Stage 690
- ✨ Crash FX: directional spark streaks, tumbling glass/metal shards, dust burst, ground impact ring, roof-scrape sparks in rollovers — pooled + distance-LOD.
- ⚡ FPS: far parked/traffic cars skip collision physics entirely.
- 🎨 MAX default, Free Roam no score, saves preserved.

## Nitroverse Demo — Stage 689
- 💥 Crash deformation: front/rear/side/roof crumple by impact direction + speed, persistent until repair/respawn. Popped hood/trunk, ajar door, drooping bumpers, scrape streaks, cracked glass.
- 🛞 Suspension pitch/roll springs (accel/brake/cornering/impact kicks), hard hits crumple-absorb instead of bouncing.
- 🎨 MAX default, Free Roam no score, saves preserved.

## Nitroverse Demo — Stage 688
- ⚡ FPS: car + wheel templates are now welded/indexed on the GPU — identical look, far fewer vertex-shader runs per car.
- 🎨 MAX default, Free Roam no score, saves preserved.

## Nitroverse Demo — Stage 687
- ⚡ FPS: front-to-back opaque city/car draw order for early-z, far traffic skips obstacle scan. Same look, screenshot-verified.
- 🎨 MAX default, Free Roam no score, saves preserved.

## Nitroverse Demo — Stage 686
- ⚡ FPS: far pedestrian/bird ellipsoid floors lowered + fixed brake calipers (dynamic verts 158,790→134,058 measured). Near detail unchanged.
- 🎨 MAX default, Free Roam no score, saves preserved.

## Nitroverse Demo — Stage 685
- ⚡ FPS: GPU wheel templates — wheels built once, spin/steer in shader, zero per-frame wheel upload (dynamic verts 208,746→158,790 measured). Cars unchanged.
- 🎨 MAX default, Free Roam no score, saves preserved. Not claimed fixed until Eason laptop-tests.

## Nitroverse Demo — Stage 684
- ⚡ FPS: city chunk frustum cone tightened so behind-camera blocks stop drawing; near city unchanged.
- 🎨 MAX default, Free Roam no score, saves preserved.

## Nitroverse Demo — Stage 683
- ⚡ FPS: detail-2 cars are player-only now; traffic/police/peers cap at mid detail, far canopy grids leaner. Hero car unchanged.
- 🎨 MAX default, Free Roam no score, saves preserved.

## Nitroverse Demo — Stage 682
- 🐛 Fixed Stage679 light-pool circle index that black-screened the renderer; FPS pill now updates even if a frame errors.
- 🎨 Cars untouched up close. MAX default, Free Roam no score, saves preserved.

## Nitroverse Demo — Stage 681
- ⚡ FPS: far/mid car loft leaner (hero MAX car unchanged), vehicles culled at 2200u, FPS pill clear of score box.
- 🎨 Cars untouched up close. MAX default, Free Roam no score, saves preserved.

## Nitroverse Demo — Stage 680
- 🗂️ Update log repaired: Stages 667–675 entries restored, titles no longer rewritten by bumps, admin subtitle stage fixed.
- ⚡ Deep FPS work from Stages 667–679 packaged for laptop testing — not claimed fixed until Eason tests.
- 🎨 Cars untouched up close. MAX default, Free Roam no score, saves preserved.

## Nitroverse Demo — Stage 679
- ⚡ FPS: leaner contact shadows, light pools, gift bows, Christmas tree and sky discs — same look, fewer dynamic verts uploaded per frame.
- 🎨 Cars untouched up close. MAX default, Free Roam no score, saves preserved.

## Nitroverse Demo — Stage 678
- ☁️ Login hardened for real: long passwords typeable, existing short-password accounts reroute to LOGIN, duplicate names pick the password-matched ID, restore typo can't become your new password. (Stage 677 was an empty bump.)
- 🎨 Cars untouched. MAX default, Free Roam no score, saves preserved.

## Nitroverse Demo — Stage 677
- ☁️ Login hardened: long passwords typeable, existing short-password accounts reroute to LOGIN, duplicate names pick the password-matched ID, restore typo can't become your new password.
- 🎨 Cars untouched. MAX default, Free Roam no score, saves preserved.

## Nitroverse Demo — Stage 676
- ⚡ FPS: leaner mid/far wheels, far cars skip shadow-map pass, tighter shadow chunks, MAX pixel cap trimmed — hero car and near map unchanged.
- 📊 FPS pill moved clear of the chase banners.
- 🎨 Cars untouched up close. MAX default, Free Roam no score, saves preserved.

## Nitroverse Demo — Stage 675
- ⚡ FPS: physics substep cap lowered (launch speed keeps finer step), shadow casters culled to sun frustum.
- 🎨 Cars untouched. MAX default, Free Roam no score, saves preserved.


## Nitroverse Demo — Stage 675
- ⚡ FPS: ped/officer segment caps by distance, ellipsoid allocation removed, physics substeps capped so low FPS can't spiral.
- 🎨 Cars untouched. MAX default, Free Roam no score, saves preserved.


## Nitroverse Demo — Stage 675
- ⚡ FPS: LOD hysteresis fixed (mid cars drop detail at 570u, not 1240u), ped segment caps by distance, template cache raised with LRU.
- 🎨 Cars untouched. MAX default, Free Roam no score, saves preserved.


## Nitroverse Demo — Stage 675
- ⚡ DEEP FPS: car bodies are GPU-resident templates now (uploaded once, model-transform uniform) — no per-frame CPU transform/re-upload. Same car models.
- 📊 Small FPS + frame-time pill on HUD for performance testing.
- 🎨 Cars untouched. MAX default, Free Roam no score, saves preserved.


## Nitroverse Demo — Stage 675
- ☁️ Stage numbers synced everywhere (client, server /health, admin) so old-cache detection works.
- 🎨 Cars untouched. MAX default, Free Roam no score, saves preserved.


## Nitroverse Demo — Stage 675
- ⚡ FPS: parked cars capped at mid detail, tighter mid LOD, leaner contact shadows/sky/snow. (Stage 669 was an empty bump.)
- 🎨 Cars untouched. MAX default, Free Roam no score, saves preserved.


## Nitroverse Demo — Stage 675
- ⚡ FPS: parked/peer cars capped at mid detail, tighter mid LOD, leaner contact shadows/sky/snow.
- 🎨 Cars untouched. MAX default, Free Roam no score, saves preserved.


## Nitroverse Demo — Stage 675
- ⚡ FPS: ellipsoid/limb/cloud geometry diet (car templates stay full detail), static/dynamic vertex split in Settings readout.
- 🎨 Cars untouched. MAX default, Free Roam no score, saves preserved.


## Nitroverse Demo — Stage 675
- ⚡ FPS: far buildings/props use cheap box path (near chamfers kept), tighter car LOD, leaner shadow chunks + minimap.
- ☁️ Login buttons armored visible + compact card on short screens (LOGIN/SIGN UP never below fold).
- 🎨 Cars untouched. MAX default, Free Roam no score, saves preserved.


## Nitroverse Demo — Stage 675
- ☁️ Account safety: SIGN UP with your existing username+password now logs you in and keeps progress (never a fresh-start trap after server restart).
- 🎨 Cars untouched. MAX default, Free Roam no score, saves preserved.

## Nitroverse Demo — Stage 664
- 🌉 Map: highway sign gantries + tunnel portals, parking-garage signage/edge paint, park ponds + playgrounds.
- 🎨 Cars untouched. MAX default, Free Roam no score, saves preserved.

## Nitroverse Demo — Stage 663
- 🌳 Map: lamps/traffic lights face the road with mast arms, sunlit tree canopies, stone tree pits.
- 🎨 Cars untouched. MAX default, Free Roam no score, saves preserved.

## Nitroverse Demo — Stage 662
- 🛣️ Map: dark premium asphalt, raised medians, dark intersection aprons, corner islands + tactile pads.
- 🎨 Cars untouched. MAX default, Free Roam no score, saves preserved.

## Nitroverse Demo — Stage 661
- ⚡ PERFORMANCE FIX: MAX native resolution + MSAA (removed 1.35x supersampling), 1024 shadows, leaner shader/LOD/minimap. MAX detail kept, far less GPU work.
- 🎨 Cars untouched. MAX default, Free Roam no score, saves preserved.

## Nitroverse Demo — Stage 660
- ⚡ PERFORMANCE: MAX now native resolution + MSAA (no 1.35x supersampling tax), leaner shader/shadows/LOD/minimap — same MAX detail, far less GPU work.
- 🎨 Cars untouched. MAX default, Free Roam no score, saves preserved.

## Nitroverse Demo — Stage 659
- ☁️ LOGIN BUTTON FIXED: LOGIN — EXISTING ACCOUNT + SIGN UP both clearly visible (LOGIN was white-on-white). Title/menu LOGIN / ACCOUNT buttons kept.
- 🎨 Cars untouched. MAX default, Free Roam no score, saves preserved.

## Nitroverse Demo — Stage 658
- ☁️ LOGIN FIX: visible LOGIN / ACCOUNT buttons on the title screen + menu, account panel always on top, cloud pill opens login. Accounts/cloud restore preserved, no game password.
- 🎨 Cars untouched. MAX default, Free Roam no score, saves preserved.

## Nitroverse Demo — Stage 657
- 🏙️ Skyline upgrade: taller downtown core + district towers, deeper stone/glass facades, lit crowns/spires, horizon skyline beyond draw distance.
- 🎨 Cars untouched. MAX default, Free Roam no score, saves preserved.

## Nitroverse Demo — Stage 656
- 🛣️ Highway finish: edge lines + lane dashes on ring highway, grass-blend shoulders, per-district park tint.
- 🔍 Sharp MAX render kept. Cars untouched, Free Roam no score, saves preserved.

## Nitroverse Demo — Stage 655
- 🔍 Sharpness fix: render scale is now relative to native device pixels — MAX never renders below native resolution (DPR-3 phones were upscaling from 2/3 native = blur). Lighter vignette.
- 🏙️ Map upgrade continues. Cars untouched, MAX default, Free Roam no score, saves preserved.

## Nitroverse Demo — Stage 654
- 🏙️ Map pass: taller downtown skyline core, rectangular towers, open-deck parking garages, darker glass, neutral asphalt/highways, bigger street trees, second traffic light per intersection.
- 🎨 Cars untouched. MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 653
- 🎨 Premium pass: stone/brick/slate city palette, taller irregular trees, car-scale gifts/props, longer-lower cars, darker glass.
- 🧭 Calm chase HUD: one score readout, compact police line, larger readable minimap, wider wrap-safe menu, neutral garage studio.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 652
- 🛡️ Kick/ban IP locks now cover state-only multiplayer clients too (no instant rejoin under a new ID).
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 651
- 🛡️ Quest resets can't be farmed by clock rollback; future-dated cloud saves can't overwrite newer progress.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 650
- 🧭 Menu buttons unified dark-glass (no candy rainbow), readable labels, toast clear of chase banners.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 649
- 🌌 Premium dark loader + title screen; demo modes skip loader instantly.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 648
- 🗺️ Minimap draws from frame 1 with dark glass backing (never a blank pale disc); compact score panel.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 647
- 🧭 Demo drive starts with clean HUD (menu hidden); ?menu shows the organized menu.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 646
- 🏎️ Closer/lower hero chase + close camera; premium dark-glass garage, cards and panels.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 645
- 🏢 Building trim now sits on the actual facade: floor bands stop covering windows, fins/shelves stop floating on towers.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 644
- 🎨 Cleaner car paint (no gradient bands across doors) and seamless building facades.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 643
- 💡 Street lamps now really light your car, road and buildings at dusk/night (was glow stickers only).
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 642
- 🛣️ Asphalt macro breakup (no tiling repeat), worn lane paint, emissive signs skip shadow cost, cheaper fog sun-glow.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 641
- 🎨 Premium UI redesign: grouped dark-glass menu (Drive/Earn/Social/System), decluttered chase HUD, circular minimap + speedometer.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 640
- ⚡ Tiny/far round parts (clouds, birds, ornaments, ped details) use leaner meshes — same look, fewer verts.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 639
- 🌤️ Your car now casts a real sun shadow like traffic/police (was only a fake contact blob).
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 638
- 🛡️ DEV MOD duplicate gift cars count their cash prize against the daily mint cap.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 637
- 🛡️ Other websites can't burn your owner lockout counters; created codes warn if they didn't save.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 636
- 🛡️ Paid RNG/Wheel rolls roll back if the server disk write fails — retrying can't double-charge.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 635
- 🛡️ Kicks/bans stick through reload on every path (DEV MOD, peer command, admin) — guests locked by room+IP too.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 634
- 👑 Owner recognized in rooms: DEV MOD can't kick you, and your gift/kick/ban/announce actually deliver (no fake success).
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 633
- 🛡️ Admin money/upgrade live updates can't double-count in cash sync anymore.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 632
- 🛡️ Replay protection keeps full 200 roll/spin IDs through sync; admin panel never shows stale data after an action; player IDs persist when assigned.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 631
- ⚡ Car-part boxes reuse scratch corners on both paths — less GC while driving.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 630
- ⚡ Chamfered buildings/props draw with scratch corners — static city rebuilds allocate far less.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 629
- ⚡ Limbs/poles/arms reuse scratch rings — less garbage in busy streets.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 628
- ⚡ Rounded shapes (people, props, car parts) reuse a scratch grid instead of allocating hundreds of arrays.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 627
- 🛡️ Admin money + role actions roll back and warn if the disk write fails.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 626
- 🛡️ Role changes report honestly if the server disk write fails (no fake success, change rolled back).
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 625
- ⚡ Shadow pass trimmed: birds, gifts and debris no longer cast moving shadow blobs.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 624
- ⚡ Far buildings keep glowing windows but skip invisible interior/mullion detail — faster city rebuilds.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 623
- ⚡ Smoke puffs + chamfered boxes stop allocating per segment/face — smoother busy scenes.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 622
- ⚡ Wheels leaner: invisible tire bands + inner sidewall removed, same silhouette.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 621
- 💡 Street lamps glow at night — soft halos around every lamp head near you.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 620
- 🌃 Night city glows: lit windows are emissive at dusk/night instead of washed-out glass.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 619
- 🎥 FOV kick wired into the chase camera (speed + nitro widen the view slightly).
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 618
- 🎥 Speed feels faster: camera FOV widens gently at high speed and on nitro (hood/top views unchanged).
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 617
- ⚡ AI scans rewired to persistent car lists (traffic, patrol, police spacing) — same driving, less garbage collection.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 616
- ⚡ Traffic + police AI no longer allocates merged car lists every physics step — fewer frame hitches.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 615
- ⚡ Cars draw faster: cached car bodies copy natively instead of vertex-by-vertex in JS.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 614
- 🌇 Skyline melts into the sky now — fog color matches the horizon at day, dusk and night.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 613
- 🚔 Traffic + police brake lights light up when they slow down; drift skidmarks form a proper ribbon that lasts longer.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 612
- 🗺️ City map fixed: police dots, your arrow, friends and waypoint pin draw again (a caching bug broke the live layer).
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 611
- ⚡ More frame-rate headroom: flat-shaded triangles reuse one scratch normal instead of allocating per face.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 610
- ⚡ Smoother frame rate: the busiest drawing helpers no longer allocate memory thousands of times per frame.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 609
- ⚡ Busy rooms stay smooth — event broadcasts are capped room-wide so nobody can flood the room.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 608
- 🚗 Reverse lights + blinking turn indicators on your car, just like a real one.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 607
- 🛡️ DEV MOD kicks are rate-limited and must target a player actually in the room — no kick-spam.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 606
- 🔒 Login fairness: one connection spamming passwords can't block everyone else from signing in.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 605
- 📍 Waypoint beacon: a glowing pink light pillar + floating diamond now marks your pin in the 3D world.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 604
- 🛡️ Relay-room teleport cheats clamped — peers move at real car speed.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 603
- 🛡️ Admin panel now warns if a cloud save write failed instead of claiming success.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 602
- ⚡ Admin panel refresh is cached — smoother server under load.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 601
- 🏙️ Buildings sit into the ground with deeper base shading.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 600
- 🔒 Password guessing locks out properly now — slow guessing doesn't dodge it.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 599
- ⚡ First load after an update can't stall behind a dead connection anymore.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 598
- 🛡️ Fake ADMIN ONLY cars blocked in rooms; relay-mode gifts/kicks report honestly.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 597
- 🛡️ Other websites can't fire requests at your game account; one connection can't hog the server.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 596
- 🛡️ Banned players can't secretly listen to rooms; gifts to offline players don't burn DEV MOD limits.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 595
- 🛡️ Revoking Owner/Unlock can't be dodged with a crafted save anymore.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 594
- 🗺️ City map opens instantly — static layer cached, only dots redraw.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 593
- ⚡ Leaner MAX shadows: far city blocks outside the shadow camera skip the shadow pass.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 592
- 🌳 Tree canopies blend their greens — softer, less checkerboard.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 591
- 🏎️ Speedometer arc sweeps smoothly instead of stepping.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 590
- 📍 Waypoint pin sits at its real minimap spot with a pulse ring when close.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 589
- ⚡ Smoother MAX: full-detail cars + wheels only where you can actually see the detail.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 588
- 🏙️ Buildings get wider chamfered corners + deeper roof bevels — less boxy skyline.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 587
- 🌆 Horizon fog + sun glow hide the city edge — deeper sunsets, no pop-in.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 586
- 🚔 Police direction arrow now points screen-relative — correct in every camera view.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 585
- 🏙️ District name toast no longer spams when you drive along a border.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 584
- 🗺️ City map district labels + friend names never clip off the edge anymore.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 583
- 🛡️ Revoking Owner/Unlock Everything now actually sticks on their devices (no merge resurrection) + admin told honestly if a save fails.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 582
- 🛡️ Kicked/banned guests can't just reload and rejoin the same room anymore.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 581
- 🎟️ Offline code reports no longer get lost when the server is busy — they retry safely.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 580
- 🛡️ Leaderboard hides player IDs (masked) — nobody can copy your ID to steal your spot after a server reset.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 579
- 🗺️ City map edge markers stay inside the map frame.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 578
- 🗺️ Escape closes the city map fully (refresh timer stops too).
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 577
- 🗺️ Map panel shows your waypoint distance + district live.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 576
- 🗼 Landmarks now visible from farther away — navigate by skyline across districts.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 575
- ⚡ Faster start kept: update-log head trimmed back to 40, older notes stay lazy.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 574
- 🚨 Night chases: nearest police lightbar now washes the street red/blue for real.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 573
- 🛡️ Imported/old saves: waypoint coordinates clamped to the city — no broken pins.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 572
- 💡 Night balance: fake headlight glow toned down now the real beam does the lighting — less wash, more depth.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 571
- ⚡ Smoother MAX: distant officers skip vest/helmet detail (rifle + silhouette stay).
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 570
- 📍 Help + map panel now explain waypoints (tap map to pin, tap pin to clear).
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 569
- 🗼 District landmarks: Summit peak + beacon, Neon sign tower, Harbor crane, giant palms, Void monolith, Aurora arch — spot districts from the skyline.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 568
- 📸 Demo/screenshot modes skip the login wall too — straight into gameplay for shots.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 567
- 📸 Demo/screenshot modes no longer hide gameplay behind the MAX warning.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 566
- 💡 Real headlights: your beam now lights buildings, cars and people at night — not just a glow on the road.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 565
- 🔥 Fire looks like fire: flames glow additively over sorted smoke — wrecks read way better at night.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 564
- 📍 Waypoints! Tap the big map (N) to drop a pin — pink arrow + distance on the minimap guide you there. Landmarks marked too.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 563
- ⚡ Faster start: 510 older update notes load only when you tap Show all — game boots lighter.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 562
- ⚡ Smoother MAX: contact shadows only near/in-front, sun glints use cheaper math — same picture.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 561
- ⚡ Smoother MAX: far/behind-camera officers + weapon drops skip drawing, distant limbs leaner — near detail identical.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 560
- ⚡ Smoother MAX: far wheels skip invisible rim detail — near wheels identical, big chases lighter.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 559
- ⚡ Smoother MAX: police lettering/badge/spotlight skip the side facing away from you — same picture, less work.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 558
- 🗺️ Full city map! Tap the minimap or press N — every district labeled, police + friends live, secret spots stay secret.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 557
- 🎟️ Code redeem balance mirrors the server exactly — never double-counted.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 556
- 🎟️ Code rewards now land in your cloud save instantly — closing the game mid-redeem can't burn a code.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 555
- 🛡️ Cloud save guard: a sync without its base version can no longer silently overwrite newer progress.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 554
- 🛡️ Multiplayer speed-hack clamp fixed: movement limit no longer scales with packet rate.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 553
- ⚡ Smoother MAX: distant round props/trees finally use their leaner detail level (a naming bug had disabled it).
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 552
- ⚡ Less per-frame garbage: district gate data built once instead of every frame.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 551
- ⚡ Leaner MAX shadows: far shadow edges use half the samples — near shadows identical.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 550
- ⚡ Leaner MAX shader: flat/matte/far surfaces skip invisible texture + specular math — near look unchanged.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 549
- 🚦 Traffic lights fixed: only the active light glows now — red, yellow, green take turns like real ones.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 548
- 🌆 Sky fixed: pale horizon fading to deep blue overhead, sunset orange at the horizon — matches the city fog now.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 547
- ⚡ Smoother MAX: cars behind the camera no longer build/upload every frame — same picture, less work.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 546
- ⚡ Smoother MAX: distant pedestrians use leaner bodies — near detail identical, far ones cost far fewer triangles.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 545
- 🏫 RNG/Wheel limits now follow your player ID — a whole class on school Wi-Fi no longer locks each other out.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 544
- 🛡️ Admin panel can now revoke Owner / Unlock Everything — no grant is forever by accident.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 543
- ⚡ Smoother frames: dynamic geometry double-buffered, no GPU sync stalls.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 542
- ⚡ Leaner MAX shader: far detail gates + cheaper vignette/glint math, near look unchanged.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 541
- ⚡ Leaner sky: sun/stars/clouds draw with far fewer triangles, same look.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 540
- 🚔 Bust warning + drift charge bars now show in 3D, not just the fallback.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 539
- 🏎️ Drift skidmarks now show in 3D and linger on the road.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 538
- ⚡ Admin account list stays fast at any size — summaries built for the top 200 only.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 537
- 🏫 Shared Chromebook safe: cloud token only works for the exact signed-in player ID.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 536
- 🛡️ DEV MOD fairness: undelivered gifts refund the daily cap; announce limit follows the player.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 535
- 🛡️ Daily + treasure rewards can't be farmed by rolling the device clock back.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 534
- 🏆 RNG/Wheel achievements can actually be earned now — rolls count when granted.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 533
- 🎲 Fair rolls survive restarts: a paid RNG/Wheel retry can never charge twice.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 532
- 🖥️ Nitroverse tab icon added — no more blank favicon.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 531
- ☀️ Sun disc now sits where the light and shadows actually come from.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 530
- 👑 Owner-ability ground rings now fade at both edges instead of hard-cutting.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 529
- ⚡ Less per-frame garbage: debug camera state throttled, sun matrix only rebuilt when shadows re-render.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 528
- 🌃 Night/dusk mood now graded in the shader — removed the full-screen tint layer that also dulled the HUD.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 527
- ⚡ Chase HUD pulse is now a cheap opacity fade instead of repainting its background every frame.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 526
- 🌃 Night signs glow stronger; daytime distance haze now matches the sky horizon colour.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 525
- 🎨 No colour banding: final-frame dither smooths fog and dusk gradients.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 524
- 🎨 Far textures cleaner: wider atlas inset stops neighbouring tiles bleeding into distant grass/roofs.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 523
- ⚡ Shadow speed: PCF taps skipped where the shadow edge-fade already fades to unshadowed.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 522
- ⚡ MAX shader speed: sun-reflection dot computed once, power curves via multiply chains.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 521
- ⚡ MAX shader speed: sine-free hash replaces sin-based noise (patterns look the same, much cheaper per pixel).
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 520
- 🛡️ Version honesty: the internal stage constant was stuck at 470 — backups, save version and the old-cache warning now track the real stage.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 519
- 🖥️ Admin honesty: account list says when it is showing the top 200 of a bigger total.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 518
- ⌨️ Help HUD now lists Q / Shift+Q ability quick-swap with the rest of the controls.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 517
- 🛡️ DEV MOD daily cap: gift minting capped at $5M + 20 cars per day — owner gifts stay unlimited.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 516
- 🛡️ Small honesty fixes: gift typos never burn the cooldown, dead codes never pollute the registry, admin cookie always Secure in production.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 515
- ⚡ Lighter cloud: sync skips the full save download when nothing changed, and the admin account list stays fast at any size.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 514
- 🎟️ Code honesty: redeeming while the server wakes up asks for a retry instead of granting past revocation — truly offline redeem still works.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 513
- 🎲 Fair rolls, paid once: server RNG/Wheel now deduct from your cloud balance before revealing — no outcome-shopping, guests still roll locally.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 512
- 🎄 Event-only means event-only: LIMITED/EXE proof on existing cloud accounts must be earned during the event — restore after a wipe still keeps earned items.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 511
- 🏫 Shared Chromebook safe: cloud identity only binds to the account actually signed in — the last student's token is never sent.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 510
- 👢 Fair kicks: DEV MOD kicks only land on players actually in the room — nobody can be pre-kicked or locked out of multiplayer.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 509
- 🔑 Restore never locks out: older 4-5 character passwords can restore after a server wipe again; new signups still need 6+.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 508
- 🎄 Earned LIMITED stays yours: Unlock Everything no longer strips an earned Santa's Sleigh or Santa, and never fakes Christmas proof.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 507
- 🎟️ Code honesty: A global code's admin label can no longer be spoofed by whoever redeems it first.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 506
- 🆓 Free stays free: Deploy config no longer carries a paid disk, and account data files are git-ignored.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 505
- 🎁 Gift honesty: ADMIN ONLY cars can no longer be gifted through room commands either — one rule everywhere.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 504
- 🖥️ Honest graphics readout: Settings now shows FPS, frame time and vertex count — your manual choice, never auto-lowered.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 503
- 🌆 Horizon depth: Far fog now reaches the city edge so buildings melt into the sky instead of popping out.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 502
- ⚡ Quick-swap abilities: Q cycles your owned abilities and Shift+Q goes back — equipped stays until you change it, never auto-fires.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 501
- 🌐 Fair rooms: Repeat teleport snaps in multiplayer are clamped — portals and respawns still work.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 500
- 🛡️ Sturdier logins: A malformed saved account can no longer crash the server for everyone.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 499
- 🔑 Stronger sign-ups: New and changed passwords need 6+ characters (old logins still work), and parallel sign-ups can't exceed account caps.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 498
- 🌐 Relay privacy: Public relay rooms no longer broadcast player IDs or fake owner/LIMITED cars and characters.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 497
- 🔒 Lock + LIMITED honesty: Relock strips ADMIN/LIMITED cars and Santa too, and non-owner Unlock Everything no longer fakes Christmas gifts.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 496
- 🛡️ Server stays up: Oversized requests can no longer permanently block logins, sync and codes until restart.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 495
- ⚡ Leaner ground FX: Oil slicks, headlight pools and taillight glow discs use shared cached unit circles instead of fresh trig per car at night.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 494
- 🌌 Leaner sky II: Sun halo, cloud discs and the 110-star field use cached circles/positions instead of fresh trig every frame.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 493
- ⚡ Leaner wheels III: Tire profile and tread colors are shared tables instead of rebuilt for every wheel of every car every frame.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 492
- ⚡ Leaner wheels II: Rim face, brake disc, spokes, hub and lugs rotate from cached unit circles — no per-segment trig per wheel per frame.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 491
- ☁️ Softer clouds: Feathered alpha discs behind each cloud puff melt the hard ellipsoid edge into the sky on MAX.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 490
- 🛡️ Safer admin rows: Player, room and code buttons in /admin now use data attributes with one delegated listener — player names can never become admin script.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 489
- 🌅 Leaner sky: The gradient dome and cap write vertices directly with zero per-frame allocations — identical sky, less GC hitch on MAX.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 488
- ⚡ Leaner logins + first load: Login session writes batch instead of fsyncing the whole store, and the first page load no longer waits for both compressions — only the one your browser asked for.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 487
- 🔐 Stronger device passwords: The local account mirror now uses PBKDF2 with a random salt — old accounts upgrade automatically on login, offline login unchanged.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 486
- 🛡️ Sturdier server: Corrupt save-store shapes are cleaned on load instead of crashing later, handler errors return a clean 500, and slow-body floods get a 503 budget.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 485
- ⚡ Leaner server: Login tokens and roles are now instant lookups instead of scanning every account, the leaderboard sorts before decorating, and redeem spam is capped per account.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 484
- 🛡️ Tighter doors: The page can now only connect to itself and the two multiplayer relays, and rate limits ignore spoofed forwarded-IP headers unless behind the real host proxy.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 483
- 👑 Owner look stays owner-only: Profile titles, frames and banners are whitelisted on the server — nobody can fake the owner decoration on leaderboards or in rooms.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 482
- 🔒 Lock really locks: Logging out or locking admin now revokes the admin page, code token and cloud session too — handing over the Chromebook can't leave owner access behind. Owner re-login restores everything.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 481
- ⚡ Leaner city draw: Street lamps got their own chunk, so the last city block behind you is finally skipped like every other block.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 480
- ⚡ Leaner wheels: Tire segments now rotate from a cached unit-circle table instead of four trig calls per segment per wheel per frame — identical wheels.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 479
- ⚡ One compress job: If a whole class opens the game right after an update, they share one background compression instead of starting one each.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 478
- ⚡ Leaner chases: Police lettering and badges reuse scratch geometry instead of allocating new points for every police car every frame.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 477
- 🗺️ Calmer minimap: The minimap redraws half as often when you are slow or stopped, and stays full-rate at speed.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 476
- 🌅 Soft sun glow: The sun and moon now have a smooth fading halo instead of a hard ellipse edge, and clouds shade like clouds again.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 475
- ⚡ Smoother MAX frames: Wheel arches and tire contact patches are baked into each car model once instead of rebuilt every frame — same look, less CPU per car.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 474
- 🏎️ Smooth car-part edges: Spoilers, trim and big car parts now shade across their chamfered corners instead of flat facets.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 473
- 🏙️ Beveled buildings catch the sun: Building corners and roof edges now shade smoothly instead of flat facets — light rolls across the chamfers on MAX.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 472
- ⚡ Faster first load: The game file now compresses in the background instead of freezing the server for everyone on the first visit after an update.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 471
- 🏎️ Full detail everywhere: Rounded parts (your car, trees, people) now measure detail distance from you — far districts no longer render your own car low-detail, and shadows never reuse a stale map after moving.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 470
- ⚡ Leaner MAX reflections: Skyline reflection detail on roads only computes at grazing angles where you can see it — paint, glass and chrome reflections unchanged.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 469
- 🔑 Change password: Settings → Cloud Account can now change your account password — other devices log out, this device and your progress stay.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 468
- 🔒 Logout really logs out: Admin and code tokens are revoked on the server when you lock/logout — a copied token stops working instantly.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 467
- ⚡ Leaner MAX shader: Fine surface grain detail skips its second noise layer far away where it is invisible — up close MAX is identical.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 466
- ⚡ Smoother MAX: The shadow map updates every other frame with its exact matrix — same soft shadows, half the shadow GPU cost.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 465
- ⚡ Leaner MAX shadows: Soft shadow sampling does one rotation instead of eight per pixel — identical shadows, less GPU work every frame.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 464
- 🌃 Cleaner streets: Fake pale lamp discs no longer show on daytime roads — real warm glow pools still light the streets at dusk and night.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 463
- 🌆 Horizon depth: Distant city now melts into sky-coloured horizon haze instead of popping at the edge — near streets keep full colour on MAX.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 462
- 🛢️ Oil Slick fixed: Slicks now expire after 8 seconds and spin later chasers during real gameplay, exactly like the card says.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 461
- ☁️ Cloud store guard: Sign-up spam can no longer grow the account store forever — existing accounts, logins and saves are never touched.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 460
- 🔒 Stronger login guard: 20 wrong password tries now locks that network and name for 10 minutes — legit logins and Chromebook restore are never locked by someone else.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 459
- ☁️ Fair cloud sync: Each account gets its own generous sync budget, so one flooding account can't slow cloud saves for everyone else.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 458
- 🛡️ Exact heal/wanted: Admin heal and wanted by name now reach the real logged-in account — a room impostor using the same name gets nothing.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 457
- 🎟️ Class-friendly codes: Only wrong code guesses count toward the redeem limit now — a whole class redeeming a real code on school Wi-Fi no longer locks itself out.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 456
- 🛡️ IPv6-proof limits: Rotating IPv6 addresses inside one network can no longer bypass login, code and owner lockouts — school IPv4 networks work exactly as before.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 455
- 🌐 Room spam guard: Shock, prop and shoot room events are rate-limited per sender on the server — legit ability and minigun cadence is untouched, 40-per-second broadcast spam is dropped.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 454
- 🏫 School-NAT friendly: Cloud sync and multiplayer connection caps per network are raised so a whole class on one school network no longer locks each other out — per-account and slow-consumer guards still apply.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 453
- 🎟️ Honest global codes: If the server cannot save a global-code claim to disk, redeeming rolls back with a retry message instead of granting a reward a restart would let you claim twice.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 452
- ☁️ Honest cloud sync: A save the server has only queued (not yet on disk) no longer moves your cash sync baseline — the next sync re-pushes it, so a server restart in that window cannot roll your cash back.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 451
- ⚡ Leaner substeps: Oil-slick and on-foot car checks iterate the vehicle lists directly instead of copying them into a new array every physics substep.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 450
- ⚡ Leaner frames: Gift colors and contact-shadow trig tables are built once instead of recreated every frame — identical picture, less garbage.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 449
- 🌧️ Leaner rain: The rain overlay redraws at 30fps instead of every frame and reuses its canvas node — same wet look, half the overlay work.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 448
- 🗺️ Leaner minimap: District gate and marker coordinates are shared constants instead of rebuilt arrays on every minimap redraw — same map, less garbage.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 447
- ⚡ Leaner physics: The vehicle collision solver reuses its bodies list instead of allocating a new one every physics substep — same pileups, less garbage.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 446
- ⚡ Leaner panel check: The pause-when-panel-open check reuses cached panel nodes instead of scanning the page every time — same pause behavior, less work.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 445
- ⚡ Far-detail diet: Small round props, pedestrians and birds far from the camera use fewer segments — up close MAX is identical, far away they were subpixel detail anyway.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 444
- 🖥️ Calmer HUD: The police/home/enter-car HUD reuses cached nodes and only writes to the page when something actually changes — same look, less layout work while driving.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 443
- ⚡ Leaner collisions: Building collision reuses one scratch wall instead of allocating a fresh object for every building, every pass, every car — same crashes, less garbage for the Chromebook to collect.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 442
- 💾 Smoother saving: Rapid cash pickups no longer rewrite your whole save file every single time — saves batch within a blink, and closing or hiding the tab still saves instantly.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 441
- 🛢️ Ability honesty: Oil Slick only spins chasers actually behind you and its card says the slick stays 8s; Reality Break cannot land in the ocean and lands under control instead of at full speed.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 440
- 🏎️ True garage MPH: Garage cards and detail now show each car real tier top speed (Common 85 up to EXE 125, owner car custom) instead of a stale placeholder number.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 439
- 🌋 No invisible Ember walls: Ember Vault park blocks no longer collide with hedges, trees and benches that are not drawn there — the secret map drives as it looks.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 438
- 👢 Kicks really kick: Room kick/ban commands are now enforced by the server — a modified client can no longer ignore the kick and rejoin instantly.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 437
- ⚡ Background tab diet: Role refresh pauses while the tab is hidden instead of polling the server — it resumes on the next tick when you come back.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 436
- ⚡ Leaner frame loop: The open-panel check reuses cached page nodes instead of searching the page three times per check — same pause behavior, less work every frame.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 435
- 🌐 Room spam guard: One connection can no longer create rooms fast enough to lock everyone else out of multiplayer — joining existing rooms is unchanged.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 434
- 💾 Honest code redeem: If the server cannot save a code claim, redeeming now rolls back and asks you to retry instead of fake success that a restart would undo.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 433
- 🎟️ Stronger new codes: Newly created server codes must be 8+ characters so they cannot be guessed — codes already made still redeem exactly as before.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 432
- 🎯 Exact admin targeting: Admin money/unlock/role actions now need the exact username or player ID — a partial name can no longer land on a unique-but-wrong account.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 431
- 🛡️ Role cache bound to account: A cached DEV MOD/ANNOUNCER role on a shared Chromebook no longer shows for the next account — it only loads for its own login and clears otherwise.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 430
- 🔒 Owner lockout everywhere: Signing a GLOBAL code in /admin now shares the owner-code lockout, and LIMITED sleigh/Santa cosmetics in multiplayer need stored proof like the owner car.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 429
- 📣 Honest panel delivery: /admin heal/wanted report failure if the player's connection dropped instead of fake success.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.
## Nitroverse Demo — Stage 428
- 🛡️ Offline code reports keep owner: offline GLOBAL-code reports are bound to the player who redeemed and survive identity errors — never dropped or credited to the wrong account.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.
## Nitroverse Demo — Stage 427
- 🛡️ Escaped labels: device labels and code-list values are escaped/coerced before rendering — no HTML injection through a crafted label.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.
## Nitroverse Demo — Stage 426
- 🛡️ Newest code claims kept: server save cleanup keeps the newest 500 code claims instead of dropping them — a just-redeemed code can't become redeemable again.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.
## Nitroverse Demo — Stage 425
- 🛡️ Save junk dropped: imported/migrated saves keep only real game fields (same list as the server) — junk can no longer bloat storage or silently break cloud sync. Name + code-claim lists sanitized.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.
## Nitroverse Demo — Stage 424
- 📣 Honest announcements: announcements no longer banner twice (live + poll), and owner gift/kick only report success when the target is actually in the room.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.
## Nitroverse Demo — Stage 423
- 🛡️ No remote prop griefing: multiplayer prop destruction must come from near the prop (server + relay checked) — no destroying trees/lamps across the map from anywhere.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.
## Nitroverse Demo — Stage 422
- 🔒 Relock really locks: LOCK ADMIN now clears the in-memory code token + signing key, and the owner-device flag is bound to your player ID — another account on a shared Chromebook no longer inherits owner. Your own restore still works.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.
## Nitroverse Demo — Stage 421
- 🛡️ Server hardening: role lookup skips the all-accounts scan when no legacy role exists, and the forwarded IP used for rate limits must be a real IP.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.
## Nitroverse Demo — Stage 420
- 🛡️ Honest car gifts: gifting or coding an ADMIN ONLY car now errors honestly instead of fake success — one giftable-car rule on every path.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.
## Nitroverse Demo — Stage 419
- 🛡️ Code endpoint hardening: direct code update/delete endpoints reject crafted ids like __proto__ (prototype pollution) — legit hex ids unchanged.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.
## Nitroverse Demo — Stage 418
- 🛡️ Cash code mint fix: redeeming a cash code now records the claim like car codes do — it can no longer be redeemed over and over offline. Amounts clamped, LIMITED cars rejected in the grant itself.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.
## Nitroverse Demo — Stage 417
- 🎄 Rounder Christmas tree: tree layers use 18 segments with a round trunk — no more decagon silhouette.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.
## Nitroverse Demo — Stage 416
- 🎄 Round ornaments: Christmas tree lights and ornaments are round baubles instead of cubes.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.
## Nitroverse Demo — Stage 415
- ☁️ Smoother sky: clouds, sun/moon and night stars are rounder — no more 12-gon clouds or square stars.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.
## Nitroverse Demo — Stage 414
- 📦 Smaller first load: the game page is served brotli-compressed (gzip-9 fallback), cached after first hit — faster first load on school Wi-Fi, same game.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.
## Nitroverse Demo — Stage 413
- 🚔 Leaner police lettering: POLICE door lettering keeps its stroke quads + end caps and drops the per-point joint fans — ~85% fewer lettering vertices per police car, same read.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.
## Nitroverse Demo — Stage 412
- ⚡ Organic forms, leaner: ellipsoids and limbs reuse their grid/ring points instead of recomputing trig 4x per quad — identical models, faster city rebuilds and pedestrians.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.
## Nitroverse Demo — Stage 411
- ⚡ Leaner template cache: car template key is a cheap concat (only neon/spoiler matter) and eviction uses a use-counter — no per-frame stringify or dictionary churn.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.
## Nitroverse Demo — Stage 410
- ⛵ Boat quality fix: boat hull detail now follows its own distance (hero when you drive it) instead of inheriting whatever car rendered last.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.
## Nitroverse Demo — Stage 409
- 🗺️ Minimap footer fix: minimap district/N/gate footer now sits in a pill inside the circle instead of being clipped by it, and score/combo HUD nodes are cached.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.
## Nitroverse Demo — Stage 408
- 🌑 Shader fix: Stage403 shader helpers moved to file scope — they were inside main(), which failed shader compile (blue world in real Chrome capture). MAX shader compiles again.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.
## Nitroverse Demo — Stage 407
- 🪧 Round sign poles: street signs get a round pole with a ball finial instead of a square post.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.
## Nitroverse Demo — Stage 406
- 🗑️ Round trash cans: trash cans are tapered round bins with dome lids instead of boxes (still destructible).
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.
## Nitroverse Demo — Stage 405
- 🧯 Round hydrants: fire hydrants are round-bodied with dome caps and side nozzles instead of stacked boxes.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.
## Nitroverse Demo — Stage 404
- 🚦 Real traffic lights: traffic lights get a round pole, round glowing red/yellow/green lenses and visors instead of flat boxes.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.
## Nitroverse Demo — Stage 403
- ⚡ Leaner shader math: fragment shader squares/cubes use multiplies instead of pow() — identical picture, less GPU work per pixel at MAX.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.
## Nitroverse Demo — Stage 402
- ♿ Dialog panels: every panel now reports as a labeled dialog to screen readers and every ✕ close button has a Close label.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.
## Nitroverse Demo — Stage 401
- ⚡ Cached sky: sky dome trig is cached per quality level instead of recomputed every frame — identical sky, leaner frames.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.
## Nitroverse Demo — Stage 400
- ⚡ Leaner minimap: minimap backing store trimmed 300→224px (still 2x its display size, same drawing) — less canvas fill work every frame on Chromebook.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.
## Nitroverse Demo — Stage 399
- ⚡ No brake-press hitch: brake/flicker no longer force a full car-mesh rebuild — the bright brake light bar is drawn live over the cached template, so first brake press and damaged-car flicker stay smooth.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.
## Nitroverse Demo — Stage 398
- 🖥️ Settings render-scale readout now shows the true effective scale after the device-pixel cap instead of the requested scale.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 397
- 🎟️ Redeem double-tap can no longer double-grant a code, and a rejected ADMIN car code no longer burns your claim.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 396
- 🛡️ Admin gifts by name can no longer be stolen by a name impostor in a room — if that name has a cloud account, only its logged-in peer receives it.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 395
- 🛡️ A banned player ID can no longer be re-adopted by a fresh registration after a storage wipe.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 394
- 🛡️ Multiplayer peers can no longer fake-display the owner car or owner character — the server only broadcasts them with owner proof.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 393
- 🛡️ Code update/delete now reject crafted ids like __proto__ that could pollute every object on the server.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 392
- ⚡ Leaner frames: contact shadows and snowflakes use precomputed unit-circle tables instead of recomputing trig per segment per vehicle/flake — identical picture.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 391
- ⚡ Leaner MAX frames: your car keeps full 72-segment MAX wheels, traffic/police/peer wheels use 44 — invisible at their distance, ~40% fewer wheel triangles.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 390
- 🖥️ Toasts now show above open panels instead of hiding behind them, and cards fit phone browser chrome (dvh) without clipping.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 389
- ♿ Toggle buttons now report their on/off state to screen readers (aria-pressed), and the menu button reports expanded/collapsed.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 388
- 📱 Notch-safe HUD finished: camera button, hearts, ability button, home button and wanted stars now clear phone notches and rounded corners like the rest of the HUD.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 387
- 🔒 Owner lockout really locks: partial wrong-try counts no longer evaporate every minute (4 guesses a minute never locked before), and admin login uses the same failure limiter as every other owner-code check.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 386
- 🛡️ Save honesty: admin-set graphics now stick instead of resetting to MAX on next sync, and closing the tab no longer moves the cash baseline before the save is accepted — a failed final push can't erase earnings.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 385
- 🎟️ Code + roles fixes: already-redeemed global codes now say so instead of Wrong code, and the in-game role list sends its auth token so global roles actually show online.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 384
- 🎲 Fair RNG/Wheel binding: car RNG and Ability Wheel now really send your cloud token (it was silently always empty), so rolls bind to your account's real owned set — no owned-set targeting, no school-NAT replay collisions.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 383
- 🌧️ Rain timing fix: rain now falls at the same speed on 60Hz and 120Hz screens instead of twice as fast on high-refresh displays.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 382
- 🖥️ Garage focus fix: the showroom turntable pauses while keyboard focus is inside the garage, so it can no longer drop focus to the page every 2.6 seconds.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 381
- ⚡ Leaner shader on lower presets: micro-normal noise and texture octave now skip when their visual weight is near zero — MAX picture identical, LOW/MEDIUM get real relief.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 380
- ⚡ Leaner police cars: POLICE lettering geometry and tier ranks are built once instead of rebuilt for every police car every frame — identical cars, less garbage collection at MAX.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 379
- ⚡ Leaner frames: far road gifts and Christmas gifts are distance-culled like vehicles, and damage decals no longer allocate a merged vehicle array every frame.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 378
- 🖥️ HUD/UI polish: wanted stars hide on homepage and in Free Roam, the MAX warning only shows when MAX is really on, car cards show a keyboard focus ring, and garage stat bars scale to 130 so fast cars actually differ.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 377
- ⚡ LOW really fast: LOW graphics was secretly rendering the full MAX 2048 shadow pass — now its shadows-off setting actually turns the shadow pass off. MAX unchanged.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 376
- 🌊 Living water: harbor water now reflects the sky and glitters in the sun instead of flat blue with only a specular lobe.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 375
- 🛡️ Cloud write retry: if a cloud save write ever fails, the server now stays dirty and retries in 5 seconds instead of silently dropping that progress.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 374
- ❄️ Soft snow: Christmas snowflakes are now round camera-facing soft discs instead of white boxes — no more square flakes or shadow speckles, fewer vertices at MAX.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 373
- 🛡️ Cloud save allowlist: cloud saves now keep exactly the fields the game uses — junk or crafted extra fields are dropped instead of stored forever, and camera/nitro/title settings are clamped to real values.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 372
- 🔒 Relock really locks: locking admin now clears the owner token and code-signing key from the tab, roles older than an account can no longer be inherited, and already-claimed codes never return a reward twice.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.
## Nitroverse Demo — Stage 371
- 🛡️ Role inheritance blocked: registering with a leftover DEV MOD player ID no longer inherits the role, admin Unlock Everything now really sets Ember Vault state, and sign-up can no longer bypass the login lock or leak player IDs.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.
## Nitroverse Demo — Stage 370
- ⚡ Leaner MAX wheels: wheel tread/sidewall math no longer recomputes the same trigonometry ten times per segment on every car every frame — identical wheels, less CPU at MAX.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.
## Nitroverse Demo — Stage 369
- 📱 Notch-safe HUD + keyboard garage: cash, speed, minimap and menu respect phone safe-area insets, touch taps no longer leave cards stuck lifted, and garage/dealership cars are keyboard-focusable with Enter/Space to equip or buy.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.
## Nitroverse Demo — Stage 368
- 🏎️ No LOD flicker: traffic, police, parked and peer cars keep their detail level until clearly past the boundary, so models no longer flicker between detail levels while hovering at one distance.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.
## Nitroverse Demo — Stage 367
- ⚡ Faster startup, correct shadows: road texture generation only wraps near tile edges (much faster load), shadow softness now matches each graphics preset, reduced-motion truly stops looping animations, and garage art survives graphics changes instead of repainting.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.
## Nitroverse Demo — Stage 366
- 🐦 Authored birds: circling birds now have ellipsoid bodies, heads and two-segment flapping wings angled along their flight path instead of three flat boxes.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.
## Nitroverse Demo — Stage 365
- 🌐 Room host + announce bounds: multiplayer room host now migrates to a remaining player when the host leaves instead of pointing at a ghost, and announcement dedupe/queue memory is capped so long sessions cannot grow it forever.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.
## Nitroverse Demo — Stage 364
- 🛡️ Unguessable room codes: multiplayer room codes now come from cryptographic randomness instead of Math.random, so private rooms cannot be predicted.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.
## Nitroverse Demo — Stage 363
- 🛡️ Relay multiplayer hardening: peer IDs, directions, events and prop commands from the relay are now validated and event-spam capped, so a bad peer cannot flood toasts, tracers or particles.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.
## Nitroverse Demo — Stage 362
- 🛡️ Stronger page security: content-security policy now also blocks base-tag hijacks, plugin objects and off-site form posts on the game and admin pages.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.
## Nitroverse Demo — Stage 361
- 🛡️ Account store hardening: cloud data file is written owner-only (0600), file handles always close even if a write fails, and corrupt-store quarantines keep only the newest 3 instead of piling up.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.
## Nitroverse Demo — Stage 360
- ⚡ Night frames lighter: the sun shadow map no longer renders all night when there is no sun to cast it — lamp glow and headlight beams carry the night look, day/dusk shadows unchanged.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.
## Nitroverse Demo — Stage 359
- 🛡️ Admin amounts fixed: invalid, zero or negative gift amounts now error instead of silently granting $1, and /score understands 1B-style amounts instead of zeroing the score.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.
## Nitroverse Demo — Stage 358
- 🛡️ Admin grant targeting: live cash/unlock/score grants addressed to a player ID now only reach that logged-in account — a peer who copies the ID as their display name gets nothing.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.
## Nitroverse Demo — Stage 357
- 🛡️ DEV MOD room-command guard: gift/gift-car through the room now require a logged-in target (no unauthenticated-alt self-gift), and DEV MOD can no longer kick the owner or another DEV MOD through room commands.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.
## Nitroverse Demo — Stage 356
- 🌃 Taillight glow: cars now cast a soft red glow pool behind them at dusk and night, matching the headlight beams in front.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.
## Nitroverse Demo — Stage 355
- 🛡️ Cloud save bounds: achievement and battle-pass lists in cloud saves are now deduplicated and capped to real values, so a bloated or crafted save cannot grow account storage without limit.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.
## Nitroverse Demo — Stage 354
- 🌧️ Better rain, less cost: rain now falls in two depth layers (far faint streaks, near bright ones), renders at capped resolution instead of full-screen, and pauses while the tab is hidden.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.
## Nitroverse Demo — Stage 353
- ⚡ Far-field shader diet: building/ground macro-noise detail now fades to its average beyond clear view distance instead of running value-noise math on every distant pixel — near MAX unchanged.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.
## Nitroverse Demo — Stage 352
- ⚡ Sky drawn last: the sky dome, sun and clouds now render after the city and cars, so the GPU skips shading sky pixels hidden behind buildings — same MAX picture, less wasted work every frame.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.
## Nitroverse Demo — Stage 351
- 🛡️ Leaner health check: the public /health endpoint no longer broadcasts room/player/account/role counts to anyone who asks — the game only ever needed stage, server time and boot id.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.
## Nitroverse Demo — Stage 350
- 🌃 Headlight beams: at dusk and night every car now throws soft volumetric light cones from its headlights down to the road pool, not just a glow ellipse on the asphalt.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.
## Nitroverse Demo — Stage 349
- 🛡️ Save sanitize hardening: claimed ADMIN ONLY cars are stripped from cloud saves unless admin Unlock Everything granted them, and junk achievement/battle-pass fields can no longer crash save sync.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 348
- 🛡️ DEV MOD gift guard: DEV MOD gift/gift-car now require a logged-in target — joining a room without a cloud token no longer hides a self-gift cash mint.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 347
- 🛡️ Police lettering fix: a Stage339 comment swallowed the lettering size declaration, breaking police car rendering — restored and verified in real Chrome.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 346
- 🌃 Lamp glow: street lamps cast warm glow pools on the road at dusk and night, matching the lamp grid.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 345
- 🗺️ Smoother minimap: police/boat minimap icons are cached sprites instead of emoji text drawn every frame for every unit.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 344
- 🛡️ City render fix: a Stage340 comment swallowed the shadow-chunk declaration on its line, breaking city rendering every frame — restored and verified in real Chrome.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 343
- 🛡️ Cloud boot fix: remembered-session login no longer crashes cloud init with a TDZ error before it starts, and the last caught frame error is recorded for diagnosis.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 342
- 🌴 District trees: Palm Coast/Sunset get real palm trees, Summit gets snow-capped blue-green conifers, Coral Bay pink canopies, Neon Bay deep-teal trees with neon blossom, Carnival confetti canopies — districts read as different places, same collisions.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 341
- ✨ Ability world FX: Bubble Shield, Phase Shift, Time Freeze, Shadow Mode and Omega Overdrive now show pulsing in-world rings/shards/streaks around your car while active, not just HUD chips.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 340
- ⚡ Fewer hitches: your car's model template can no longer be evicted from cache by traffic (no mid-drive rebuild stutter), and the static city rebuilds a third less often with the same visible edge distance.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 339
- ⚡ Leaner wheels: wheels no longer build brake discs, spokes, hubs and lugs on the invisible inner face, and distant police cars skip unreadable door lettering — same look, less geometry rebuilt every frame.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 338
- 🌑 Soft contact shadows: car contact shadows and night headlight pools now render in the transparent pass with real alpha falloff instead of solid dark/tan ellipse stickers, and no longer cast into the shadow map.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 337
- 🖥️ Admin edits survive refresh: the /admin panel auto-refresh no longer wipes what you are typing, overlapping refreshes cannot render out of order, and hidden tabs stop polling.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 336
- 🎨 MAX at full ceiling: MAX graphics now start at the full 1.75x resolution ceiling instead of 1.6x waiting for headroom that rarely comes — sharper edges and textures from the first frame, still never auto-lowered.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 335
- 🌐 Peer wheels spin: multiplayer peers' wheels and steering now animate from their real state — the receive whitelist was silently dropping wheel/steer, so other players' cars looked frozen.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 334
- 🛡️ Imported saves stay put: importing a save file while logged in now keeps your account's player ID, so the imported progress cannot disappear or switch accounts after reload.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 333
- 🛡️ Rate-limit memory bound: multiplayer state rate limiting now checks the IP bucket before creating per-player entries and hard-caps its memory, so rotating fake IDs cannot grow server memory.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 332
- 🛡️ Signup race closed: parallel signups can no longer bypass the per-username account cap or create duplicate username+password accounts — both are rechecked right before the account is created.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 331
- 🌑 Shader spec-safety: the last reversed smoothstep calls (undefined behavior in GLSL, a blue-screen risk on some Chromebook GPUs) are now spec-safe with identical output.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 330
- 🏙️ Skyline depth: far towers now carry subtle floor-slab and bay rhythm in the shader, distance-faded to avoid shimmer — the skyline stops reading as flat colored slabs.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 329
- 🏎️ MAX cars detailed farther: car detail distance now follows your graphics preset — on MAX nearby traffic and police keep the detailed mesh much farther instead of dropping to the cheap shape in clear view.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 328
- ⚡ Leaner MAX shader: environment reflections and PBR specular now compute only on the surfaces that use them — identical image, more frame budget for MAX on Chromebook.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 327
- 🛡️ Autosave can't be blocked: the main save now writes first and backups are best-effort, so a storage-quota error on the accounts list or a backup can never stop your progress from saving.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 326
- 🏎️ Paint flake glints: metallic paint flake now glints with the sun angle and fades with distance instead of shimmering as fixed world-space noise while you drive.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 325
- 🛡️ Unguessable code names: admin-generated redeem code names now use cryptographic randomness instead of Math.random, so generated codes cannot be predicted from other random values.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 324
- 🖥️ Faster update log: the update log renders the newest 40 stages first with a show-all button instead of building 300+ entries on every open.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 323
- 🛡️ GPU-reset safety: shadow framebuffer/link failures fall back cleanly, progress saves before a graphics-reset reload, and clock hiccups cannot rewind the frame.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 322
- 🛡️ Multiplayer hardening: relay peers are whitelisted and capped, relay buffer bounded, and state sends coalesce on slow Wi-Fi without dropping commands.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 321
- 🛡️ Server audit fixes: account flood ceiling restored (was comment-swallowed), rate maps evicted, duplicate streams closed, partial admin settings can no longer end Free Roam, unlock grants all 8 secrets.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 320
- 🗺️ Minimap view cone: a soft heading cone on the minimap shows exactly where you are facing.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 319
- 🏎️ Real car interiors: seats, headrests, dash, console and steering wheel now sit inside the glass canopy on MAX/HIGH detail cars.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 318
- ⚡ Smoother frame uploads: the dynamic vertex buffer is preallocated and updated in place instead of reallocating every frame — fewer GPU stalls at MAX.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 317
- 🏎️ Sharper garage art: cached car thumbnails render at double resolution — crisp on Chromebook/retina, still cached and lazy.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 316
- 🌧️ Real wet streets: rain now darkens asphalt and turns it mirror-wet with stronger sky/sun reflections, not just streaks on screen.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 315
- 🖥️ Calmer HUD compositing: daytime drops the full-screen tint layer, Settings labels stop updating while closed, and speed/score digits no longer jitter.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 314
- ⚡ Tiny-prop vertex diet: small ellipsoids and thin limbs use fewer segments where they are subpixel — near MAX detail unchanged, frame budget freed.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 313
- 🏎️ Leaner shader + true MAX wheels: fragments sample only the texture they use (same look), and MAX wheels now use the full 72 segments the preset promises.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 312
- ⚡ City frustum culling: blocks behind the camera no longer draw every frame — same MAX city in view, far less GPU work while driving.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 311
- 🌑 Shadow shader fix: corrected the soft-shadow rotation hash so the main shader compiles clean on every GPU (caught by real Chrome capture).
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 310
- 🌑 Softer shadows: rotated Poisson filtering replaces the hard grid — shadow edges look natural, tight by your car and soft far away.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 309
- 🎲 Fair RNG/Wheel: a pending roll/spin now survives reload and device merge — closing the game can't re-roll for a better prize, and rewards still grant exactly once.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 308
- 🛡️ Login fairness: successful logins no longer count toward the rate limit (school Wi-Fi won't lock everyone out) — wrong-password guessing is still capped per username.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 307
- 🌳 Living city: tree canopies sway in the wind, and towers/apartments now have windows on every side — no more blank skyline faces.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 306
- ⚡ MAX perf: shadow pass now draws only nearby city blocks instead of the whole 4000u city — same shadows, far less GPU work on Chromebook.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 305
- 🛡️ Multiplayer names fixed: peers show their real name again (not "Player"), and admin gift/teleport by name can't crash anymore.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 304
- 🛡️ Security: code redemption identity is your logged-in player ID only (fake device IDs can't drain codes), and every owner-code check shares one 5-try lockout.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 303
- 🛡️ Critical security: multiplayer player IDs are now only trusted from a logged-in cloud token — nobody can impersonate your ID to steal admin gifts/unlocks, and room streams require their bind secret.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 302
- ⚡ Ability cooldown fill + speed gauge now write only when their value actually changes — same look, less DOM churn at MAX.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 301
- 🖥️ Smoother HUD: cached nodes + write-on-change display, police helicopter moves on the compositor instead of layout — less DOM work while driving on Chromebook.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 300
- 🛡️ Security: DEV MOD gift-car now shares the gift cooldown on every path — duplicate gifted cars can't be farmed into instant cash anymore. Owner gifting unchanged.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 299
- 🏎️ Less blocky cars/props: large rotated parts (trim, spoilers, debris, gear) now get chamfered corners like the city buildings — same size/collision, small parts keep the fast path.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 298
- ⚡ MAX perf: far-field micro-normal grain now skips its noise math, and invisible sky/sun/cloud tessellation trimmed — near MAX look unchanged, Chromebook frame budget freed.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 297
- 🛡️ Audit fixes: username alone never promotes to server owner, Free Roam rows off leaderboard (best kept), crafted garage URL validated, role list escaped, admin settings stamp only what changed.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.
## Nitroverse Demo — Stage 296
- ⚡ Perf + scale: heavy building trim/leaf cards nearer-only LOD (near MAX unchanged), Christmas gifts no longer block chase camera.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.
## Nitroverse Demo — Stage 295
- 🌳 Foliage + framing: leaf breakup/denser cards, per-tree canopies, non-glowing blossom, closer hero chase camera, compact HUD on short screens.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.
## Nitroverse Demo — Stage 294
- 🏙️ City depth: stepped building wings/rooftop cores/terraces inside same collision, dark asphalt + worn paint, bronze window frames, deeper facade texture.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.
## Nitroverse Demo — Stage 293
- 🚶 True human scale: pedestrians/player/officers no longer giants; officers use the authored rounded body with vest, helmet and rifle instead of stacked boxes.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.
## Nitroverse Demo — Stage 292
- 🏎️ Premium grade + real car faces: calmer color/filmic, full-width rear light bar/panel/plate/diffuser, front grille face, wheels flush, alpha contact shadows.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.
## Nitroverse Demo — Stage 291
- 🛡️ Multiplayer identity binding + async password hashing: room peers can't hijack your player ID/stream, and login spam can't freeze the server.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.
## Nitroverse Demo — Stage 290
- ☁️ Living reflections: drifting cloud bands reflect in paint, glass, chrome and wet road.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.
## Nitroverse Demo — Stage 289
- ⚡ Perf: chamfered geometry only on large masses; small props/frames keep the cheap box path so MAX stays smooth.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.
## Nitroverse Demo — Stage 288
- 🏠 Skyline variety: many low storefronts get pitched roofs with ridge caps instead of flat slabs.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.
## Nitroverse Demo — Stage 287
- 🌑 Sharper shadows: tighter near shadow frustum with edge fade — crisper car/building shadows, no cutoff pop.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.
## Nitroverse Demo — Stage 286
- 🚶 Pedestrian bodies: knee/elbow joint masses, jaw taper and fingers near camera instead of stick limbs.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.
## Nitroverse Demo — Stage 285
- 🌳 Leaf-card trees: near canopies get broken leaf-cluster cards over the surface instead of a smooth blob silhouette.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.
## Nitroverse Demo — Stage 284
- 🏎️ Distinct silhouettes: cabin glass/roof/pillars now follow each body template (long SUV cabin, narrow F1, formal lux), GT fastback + upright SUV tail.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.
## Nitroverse Demo — Stage 283
- ✨ Real PBR specular: true GGX + Smith geometry + Schlick Fresnel and a clearcoat lobe on paint replace the fake shine.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.
## Nitroverse Demo — Stage 282
- 🏙️ Beveled city: building/prop corners and roof edges are chamfered instead of razor-sharp boxes, and fake building shadows softened so real shadows lead.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.
## Nitroverse Demo — Stage 281
- 🌐 Multiplayer join race fixed; closing the tab can no longer double-count cash against an admin set.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.
## Nitroverse Demo — Stage 280
- 🚀 Ability launches last full duration; quest progress and ammo pickups survive cross-device sync.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.
## Nitroverse Demo — Stage 279
- 🛡️ Save + input fixes: imported saves can't grant owner/unlock, Escape can't skip login, F no longer lowers your camera.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.
## Nitroverse Demo — Stage 278
- 🛡️ Economy fix: DEV MOD can no longer gift themselves cash/cars — same cap + cooldown as in-game gifts.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.
## Nitroverse Demo — Stage 277
- 🛡️ Shader safety: leaf sightline fade uses spec-safe GLSL so every GPU renders it the same.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.
## Nitroverse Demo — Stage 276
- ⚡ Smoother MAX: reflection math runs only on paint/glass/chrome/wet road — same look, less GPU work every frame.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.
## Nitroverse Demo — Stage 275
- 🏙️ Clean buildings: facade texture no longer ghosts fake windows over the real ones; lighter clouds for smoother MAX.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.
## Nitroverse Demo — Stage 274
- ⚡ Cleaner + faster MAX: tighter tree sightline, calmer asphalt, and shader grain that stops shimmering at distance.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.
## Nitroverse Demo — Stage 273
- 🌆 Smooth sky + hero car: real gradient sky with no band steps, and the chase camera sits closer so your car fills the frame.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.
## Nitroverse Demo — Stage 272
- 🎨 Calmer premium surfaces: asphalt/facade grain no longer sparkles like static — smoother roads and buildings, same detail up close.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.
## Nitroverse Demo — Stage 271
- 🌳 Camera-clear trees: leaves between camera and car fade out of the sightline instead of swallowing the screen.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.
## Nitroverse Demo — Stage 270
- 🛢️ Oil Slick is real now: glossy persistent slick stays 8s and spins later chasers too; pedestrian clothing uses fabric material.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.
## Nitroverse Demo — Stage 269
- ⚡ Smoother + safer play: cached daily treasure, throttled combat HUD, Escape closes every overlay, RNG/wheel balance recheck, save-import size cap.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.
## Nitroverse Demo — Stage 268
- 🛡️ Server smooth + safe: native signed-code verification, multiplayer slow-socket protection, corrupt-save quarantine, Quest Master achievement fixed.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.
## Nitroverse Demo — Stage 267
- 🏎️ Premium finish: orange-peel clearcoat, clearer glass showing real interiors, three tree species and backlit leaves.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.
## Nitroverse Demo — Stage 266
- 📷 Hero depth pass: lower telephoto chase camera, deeper natural shadows and macro facade/roof/ground material breakup — less toy-city, more finished street.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.
## Nitroverse Demo — Stage 265
- ⚡ Smoother MAX: building collision cache no longer churns the map on every hit — same collisions, fewer Chromebook hitches.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 264
- 🛡️ P0 fix: Garage/Settings/Help/RNG/Dealership/Quests panels open again (a comment was swallowing the open code), camera/invite panels pause driving, and shot-up car HP stays with the car.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 263
- 📷 Speed camera: pullback at full speed is capped so your car stays big and detailed instead of shrinking into the street.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 262
- 🏎️ Car finish: twin projector headlight eyes, rear reflectors and dark tire contact patches so cars sit on the road instead of floating.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 261
- 🏙️ Windows with life inside: curtains, blinds and warm lamp glow behind near building glass instead of flat blue panes.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 260
- 🌳 Living parks: fuller layered tree canopies with root flares, grass tufts and flower dots near you — less lollipop, more park.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 259
- 🌆 Shader depth pass: asphalt/concrete/grass/facade grain now catches the sun with procedural micro-normals, and the sky is a smooth gradient with no band steps.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 258
- 📷 Hero chase camera: your car fills the frame with real street depth (CLOSE is a true close-up), and HUD banners scale with the window instead of swallowing the street.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 257
- 📱 Ability button lifted clear of the speedometer on small screens — both fully readable while driving.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 256
- 🛡️ Multiplayer hardening: a spoofed huge event sequence can no longer lock a real player's gifts/kicks/announces out as replays.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 255
- 🎨 Customization sync fix: customizing different cars on phone and Chromebook keeps both — each car's paint/wheels/spoiler/neon merges by its own newest change.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 254
- ⚡ Smoother MAX on Chromebook: street props (trees, lamps, signs, benches) are cached per city block instead of rebuilt for every vehicle every physics step — same collisions, fewer hitches.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 253
- 🛡️ Admin settings safety: saving a player's settings in /admin can no longer silently revert their Free Roam choice or MAX graphics — only fields actually changed count as newest.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 252
- 🔫 Cross-device ammo fix: switching weapons no longer overwrites ammo you picked up on another device — only real ammo changes count as newest.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 251
- 🛞 Car damage is honest now: a shot-out tire, dead engine and body damage stay with the car when you get out and back in — no free repair by exiting.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 250
- 🛡️ Input safety: driving keys no longer work behind the multiplayer invite prompt or camera panel, and opening any panel stops input instantly instead of a few frames later.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 249
- 🏆 Achievement progress fix: nitro/boat/RNG/wheel/multiplayer stat progress now survives cloud sync and new devices instead of resetting (earned achievements were already safe).
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 248
- 📱 Small-screen HUD fix: wanted stars, police banner, Christmas gift banner, score, ability and speedometer stack cleanly on phone/Chromebook windows — no more overlapping or clipped banners while driving.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 247
- 📷 Chase camera is closer and lower — your car reads big with real street depth and towering buildings instead of a far top-down view. CLOSE view is a true close-up. Zoom/height/angle sliders and saved camera choices still work.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 246
- 🌆 Exposure/depth pass: filmic grade no longer washes dark asphalt and shadows to pale grey — roads are true dark, markings and cars pop, colourful stylized look kept.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 245
- 🎨 Your MAX (or lowered) graphics choice can no longer be overridden by an unrelated settings toggle on another device.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 244
- 🔫 Releasing the mouse no longer fires a bonus shot; redeemed gift codes survive cloud sync on every device.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 243
- 🛡️ A duplicate username can no longer inherit owner/roles — only the real unique account counts.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 242
- 🛡️ Dark asphalt base actually paints now, and multiplayer peers see your title/avatar again (comments were swallowing both).
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 241
- 📷 Screenshot/demo drive staging actually sets car angle and speed again (a comment was swallowing it).
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 240
- 🌆 Building shadows are deep blue-grey now, grounding the city instead of pale grey slabs.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 239
- 🌳 Nearby trees get rounder, smoother canopies on MAX — less faceted, same colourful look.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 238
- 🛣️ Roads are proper dark asphalt now with visible grain — markings and cars pop instead of washing into pale grey.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 237
- 🌧️ Rain puddles are now small rounded reflections that only appear while rain is on — no more giant blue slabs on dry sunny streets.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 236
- 🏙️ City depth pass: deeper blue building glass with real contrast, richer varied rooftops and warmer cream trim — colourful stylized look kept, less washed-out grey.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 235
- ⚡ Smoother on Chromebook at the same MAX quality: panel checks are cached instead of scanning the page every combat step, and HUD labels only rewrite when they actually change.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 234
- ⏸️ The MAX first-join warning now pauses the game, touch drive buttons can't fire behind panels, and multiplayer peers can't shove you in menus — peer run scores show correctly (Free Roam still sends none).
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 233
- 🚀 Nitro, Overdrive and owner boost now reach full speed (collision cap was truncating you), and picking up a weapon can never auto-fire — fresh press always required.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 232
- 🛡️ Admin mode/graphics changes now stick through cloud sync, and an admin flip to Free Roam clears the run score instantly (Chase flip starts a proper run).
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 231
- 🛡️ Critical save fix: cloud/login merges actually apply again (a comment had swallowed the merge code) and future graphics/mode stamps are capped — MAX and Free Roam choices can't get locked by a skewed clock.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 230
- 🕊️ Free Roam / Police Chase choice syncs by its own stamp — a stale settings toggle on another device can no longer revert your mode, and a cloud flip to Chase starts a proper run.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 229
- 📱 Touch fix: get-out/in, shoot, ammo and effect chips no longer hide under the drive buttons — every button tappable on phone/tablet.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 228
- 🔫 Weapon hotbar reserve ammo updates the moment you pick ammo up.
- ⚡ A locked selected ability stays selected through cloud sync — never silently swapped.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 227
- 🛡️ Bug fixes: a cloud-login conflict no longer reverts your progress until the next sync, and a graphics change saves + highlights instantly.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 226
- 🌳 Grass + tree greens deepened citywide — natural lawns and canopies instead of neon lime, same colourful stylized look.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 225
- 🎁 Christmas gifts get rounded gold bow loops + a soft glow ring — finished presents, not plain cubes.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 224
- 📷 Chase camera closer + lower by default — your car and the city's 3D depth read much bigger (adjustable in 📷 panel, saved settings untouched).
- 🏠 Rooftops varied: warm grey, terracotta, slate and sand instead of one uniform dark slab.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 223
- 🧭 Christmas HUD now points to the nearest gift with an arrow and distance, so the 100-gift Santa hunt is actually findable.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 222
- ⚡ Server stays smooth with many players: login checks are indexed instead of scanning every account, and multiplayer spam from one connection is capped (school Wi-Fi unaffected).
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 221
- 🌆 Distant skyline buildings keep their window bands instead of going blank; cars throw warm headlight pools on the road at dusk and night.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 220
- 🛡️ Bug fixes: admin money can no longer double-count after a login sync conflict; a stale phone settings toggle can't lower your MAX graphics; cloud-switched Free Roam keeps no run score.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 219
- 🌳 Trees get per-tree colour variation and sunlit crowns; car shadows fall with the sun and ground the cars with a soft dark core.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 218
- ⚡ Lower graphics presets run lighter (texture detail octave scales with preset); MAX looks exactly the same.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 217
- 🏢 Building colours at full strength (no pale wash) and deeper, richer car glass on MAX.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 216
- 🧭 On foot on shorter Chromebook screens, the leaderboard now hides so it never covers the shoot button, ammo or effect chips.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 215
- 🌐 Multiplayer: legit teleports (Ember portal, respawn, admin) now snap instantly for other players instead of ghost-crawling across the map; speed-hack clamp still active.
- 🛣️ Darker asphalt so lane paint, crosswalks and cars stand out with real contrast.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 214
- 🛡️ Bug fixes: repaired ability selection can no longer outrank your real equip on another device; daily +$250 can no longer overwrite an admin-set balance; admin star/mode changes now save and sync.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 213
- 🌆 Deeper city colour on MAX: less distance haze wash, darker natural shadows, richer saturation and contrast — buildings and roads keep their colour instead of fading pale.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 212
- 🛡️ Sign-up spam guard on the server; normal school sign-ups unaffected.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 211
- 🌳 Tree canopies deeper, more natural greens with extra variation — less neon, same stylized look.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 210
- 🌙 Night and dusk now tint the 3D fog and sunlight too — distant city no longer glows daytime-blue at night.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 209
- 🛡️ Server memory cleanup: stale gift/connection rate entries evicted.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 208
- ⚡ Smoother MAX frame rate: wheel geometry leaner at chase distance, same look.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 207
- ⚡ Equipped ability never auto-switches back to Shockwave, even if locked.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 206
- 🛡️ Profile, camera, admin-speed and nitro-cooldown settings sync by newest change — no more silent reverts.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 205
- 🌤️ Building ground shadows fall the same direction as the real sun shadows.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 204
- 🏢 Tower windows sit on the facade instead of floating; storefront windows no longer buried in the wall.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 203
- 🧭 Christmas counter no longer overlaps the police banner.
- 🔫 Weapon hotbar fits phone screens; effect chips clear the shoot button.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 202
- 🧭 Minimap and help button clear the menu dock on desktop screens.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 201
- 🧹 Removed stray code text showing under the menu dock.
- 📰 Update log entries show their own stage numbers again.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 200
- 🎄 Christmas menu label fits; help button clears the wider menu dock.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 199
- 🧭 Short screens hide the leaderboard instead of clipping it; ability button and speedometer stay clear.
- 🏷️ Menu labels fit at 800px-wide windows too.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 198
- 🚶 Pedestrian LOD: distant walkers skip face/lace/zip micro-detail you can't see; near pedestrians keep full finish.
- 🧭 Effect chips clear the ammo counter on foot.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 197
- 🧭 Center HUD stack spaced out: police banner, Christmas, toast, announcements and multiplayer no longer overlap.
- 🔫 On-foot ammo/effect chips sit above the ability button; enter-car hint clears the weapon hotbar; score panel clears the menu dock.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 196
- 🌤️ Smoke, snow and glow effects no longer cast solid blocky shadows.
- 🌳 Tree shadows are round pools instead of dark squares; blossom is round, not cubes.
- ⚡ Shadow sampling skipped on sun-facing-away surfaces — same look, less GPU cost at MAX.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 195
- 🛡️ Sync fixes: re-entering your car, camera settings, profile/title and Admin speed now stamp their change, so cloud sync can't revert them.
- 📷 Cloud camera settings now apply in the same session after login/merge.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 194
- 🏠 Rooftops finished for the chase camera: roof seams, skylights, HVAC units with round fans and a parapet lip on near buildings.
- ⚡ Near-LOD static geometry only — no per-frame cost, MAX look unchanged elsewhere.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 193
- 🧭 HUD overlap fixed: leaderboard caps its height on short screens and never covers the ability button or speedometer.
- 🏷️ Side menu widened so labels like POLICE CHASE and CHRISTMAS EVENT fit without truncation.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 192
- 🚶 Pedestrian finish: rounded scarf/zip/laces and tapered owner crown — no box people.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 191
- ⚡ Smart building LOD: windows/reflections stay far, heavy trim near only — same MAX look, far fewer wasted triangles.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 190
- 🏎️ Curved GT wing blade + tapered pylons/horns/crown spikes; glitch shards and stripes are smooth, not cubes.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 189
- 🛡️ P0 black-screen fix: shader string was truncated, MAX lighting/shadows/reflections render again.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 188
- 🏎️ Slim GT wing + flush stripes; orbiting gems instead of white cubes.
- 🛞 Arch shadow behind the tire; thin underglow/neon strips.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 187
- 🎨 Paint keeps its colour under clearcoat; building glass deeper, facades richer.
- 🌳 Organic tree model on the sample block; rounded lamp heads.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 186
- 🛡️ Peer gifts: no self-gift, DEV MOD cap + cooldown; retained state never replays commands.
- ⚡ Leaderboard cached, SSE connections capped per IP.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 185
- 🕊️ Admin score fully ignored in Free Roam; Chase admin set can lower best.
- ⚡ Locked equipped ability stays selected — never auto-switches to Shockwave.
- 🛡️ Duplicate usernames can't load each other's local save; walking into walls isn't a crash.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 184
- 🛡️ Removed the unreachable pre-authored-mesh car renderer — smaller, faster to load.
- 🚔 Slim police beacon pillar, ground slab gone.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 183
- 🏢 Tall framed windows, slimmer stone bay towers, subtler floor bands.
- 🚶 Natural pedestrian proportions — narrower torso, shoulders and head.
- 🌳 Natural tree greens, round lamp light pools.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 182
- 🌇 Layered city skyline + sun streak reflected in paint and glass.
- 🏎️ True smooth normals on lofted bodies — slopes shade as curves, not facets.
- 🛡️ Update-log stage titles repaired.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 181
- 🏎️ Sleeker cabin + longer hood, mirrors on the body with rear-facing glass.
- 🛞 Rounded tire shoulders, deep-dish tapered spokes, domed hub + round lugs.
- ✨ Curved flush grille/plates/handles — no flat boxes stuck on.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 180
- ✨ Metallic paint flake sparkle in sunlight + asphalt aggregate glints — premium materials on MAX.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 179
- 🌐 Rapid multiplayer events (minigun/prop breaks) no longer dropped as duplicates — per-sender sequence numbers.
- 🚔 Friends see the car you're actually driving, including a stolen police car with livery/light bar. Peer bumps can't shove you through walls.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 178
- 🛡️ Traffic respawns again (top-up was commented out); streets stay alive.
- 🔫 Weapon switch can never auto-fire: key-repeat, touch-release and cloud-sync paths fixed. No driving behind MAX warning/login.
- ☁️ Cash merge baseline is account-bound; multiplayer reconnect no longer marks you gone.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 177
- 🏎️ F1 front wing/endplates/halo fixed, tier markers sit on the body, police badge/spotlight cleaned, windshield toned.
- ⚡ Invisible mesh density tuned — same smooth MAX look, fewer triangles per car for smoother Chromebook play.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 176
- 🚔 Police/interceptor/SWAT/armored/military/tank now use the smooth authored mesh + livery, POLICE lettering, light bar, push bumper — no more boxy police.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 175
- 🏎️ Every body type has its own silhouette now — SUV upright, F1 low+narrow, wedge/super/gt/lux distinct cabin+hood curves, not one scaled shape.
- 🛞 Wheel size/wheelbase per body (F1 wide rears, SUV tall tires); template cache no longer mixes body types.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 174
- 🛞 Real wheel-arch cutouts — tires sit in the body, not pasted on.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 173
- 🌇 Natural MAX color grade, city skyline reflected in paint/glass.
- 🏢 Facades cleaner — geometry windows lead, texture supports.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 172
- 🏎️ Rounded nose/tail caps — no flat disc ends.
- 🚔 Police cars get full detail up close, not the boxiest model.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 171
- 🎨 MAX resolution truly max from the first frame (never auto-lowers).
- 🛡️ Soft ellipse car shadows, smarter detail distance, pedestrian material fix.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 170
- 🏎️ Premium clearcoat paint + deeper reflective glass on MAX.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 169
- 🚶 Pedestrian faces/necks/waists rounded — no box people.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 168
- 🏢 Building windows reflect sky with per-window variation — depth, not flat glass.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 167
- 🌇 Sharper natural shadows + true 16x texture filtering on MAX.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 166
- 🏎️ MAX car body/canopy/wheels/arches much denser — smooth curves, less blocky.
- 🚶 Pedestrians/trees/props rounder too.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 165
- 🎨 MAX render scale now climbs with GPU headroom (never auto-lowers).
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 164
- ❓ Help fixed: 8 secret hypers + MAX graphics note.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 163
- ⚡ City cache is LRU now — no full-clear hitch when exploring.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 162
- 🌇 Natural shadows, richer sky light, cinematic filmic grade + city depth haze.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 161
- 🚶 Pedestrians smoother + natural hip-sway walk.
- 🌳 Rounded trees/props smoother too.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 160
- 🏢 Windows get cross-mullions + sill shadows — real depth, not flat glass.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 159
- 🏎️ MAX car body mesh much denser — smoother curved panels, less faceting.
- 🛞 MAX wheels rounder; glass canopy curves smoother.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 158
- 🛡️ Server: bad JSON body returns 400 instead of hanging; admin settings keep your graphics choice.
- 🔫 Switching weapons/abilities needs a fresh press — never auto-fires.
- 🕊️ Admin score respects Free Roam (best only, never lowers).
- 💥 NaN physics body can no longer poison collisions; camera keys stay out of panels.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 157
- 🏢 Stone bay towers + darker window glass — buildings read with depth, not flat colour.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 156
- 🚶 Pedestrians: jacket stripe, zipper, backpack with straps.
- 🌳 Tree canopy underside shading, lamp light pools, slatted benches.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 155
- 🏎️ Deep glass, sky-reflection windshield, chrome window surround.
- 🏎️ Hood power bulge + crease lines, chrome side skirt.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 154
- 🏢 Buildings get real massing: floor-band materials, rounded bay-window towers, sloped mansard roofs.
- 🎨 Facade colours softened — colourful, less neon-flat.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 153
- 🏎️ Side markers slimmed, A-pillars slimmer — cleaner car sides.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 152
- 🌇 Softer natural shadows (wider PCF, no black blobs) + richer paint/glass reflections.
- 🌳 Tree canopies organic and varied — no perfect lollipop spheres.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 151
- 🌈 District gateways: round pillars, lower slim beam — frames the road, blocks less view.
- 🚶 Pedestrians rounded torso/cap/hair — no box people.
- 💡 Fog lamps are small cool dots, not yellow blocks.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 150
- 💥 Blast abilities fixed: Shockwave/Owner Wrath/etc. actually launch cars again.
- 🔫 Weapon equip applies instantly (hotbar, keys 1–7, weapon box) and survives cloud merge.
- 🏎️ Wheels flush with body, arch shadow tucked in, slim grille + flush plate.
- 🖥️ School sync can no longer block logins; code redeem/admin writes save immediately. RNG/wheel bind to your account.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 149
- 🏎️ Wheels/arches resized to real proportions — no more monster-truck look.
- 🪞 Aero mirrors flattened; real dark centre grille, chrome slats and front plate.
- 💡 Headlight lenses read clearly from the front.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 148
- 🖥️ Cloud sync no longer rate-limits a whole school network; login attempts stay strict.
- ⚡ Account writes coalesce instead of freezing multiplayer every sync; shutdown flushes.
- 🎯 Quest history keeps all 12 ids through cloud round-trips.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 147
- 💾 Cash earned during a cloud push can no longer vanish; account-switch mid-sync is guarded.
- 💾 Guest autosave + save-write retry; traffic/police/shake + character equips survive cloud merge.
- 🔫 Reload never lands in the wrong gun; departed multiplayer peers leave instantly.
- 🎨 MAX resolution never auto-lowers. Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 146
- 🏎️ Arch flares slimmed flush, headlight lens slimmer, GT roof patches gone.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 145
- 📱 Minimap stays visible on phones (compact 96px) instead of disappearing.
- 🧹 Garage header cleaned up — short and current.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 144
- 🏙️ Windows recessed with dark reveals — glass sits in the wall, not on it.
- 🏢 Mid-rise balconies are real: slab, front + side rails, balusters.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 143
- 🌳 Trees rebuilt organic: tapered trunk + branches, three offset canopy clusters, no cone pyramid.
- 💡 Street lamps curved with tapered poles and rounded heads; hedges rounded, cones round.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 142
- 🏎️ Floating trim removed: roof stripes/rails sit flush, no sill/B-pillar/arch boxes hanging off the body.
- 💡 Headlight lenses + DRL brow sit proud of the fender and read from the front.
- 🌈 District gateways slimmed — pillars clear of the road, lower beam, less view blocking.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 141
- 🏎️ MAX car finish refined from screenshot inspection: markers/liners/B-pillar flush with body, no protruding blocks.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 140
- 🗺️ District gateway arches snapped to real road centers — they frame the road entry instead of crossing blocks.
- ⚡ Server ETag revalidation: repeat loads are instant, updates still land immediately.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 139
- ⚡ Active-effect chips (Shield/Freeze/Phase/Shadow/Overdrive/Drift/Boost/God) + cooldown press feedback.
- 🧲 Cash Magnet reports hearts correctly, never +$0; Starfall counts each car once.
- 🖥️ Server: admin settings preserve MAX default; request bodies buffered UTF-8-safe.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 138
- ⚡ Building/collision cache + unchanged-autosave skip: less GC hitch on Chromebook, MAX visuals unchanged.
- 📱 True multi-touch driving: steer + gas + nitro together with pointer capture.
- 💬 Toasts wrap and stay longer for long messages (aria-live); minimap stays visible compact on phones.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 137
- 💾 P0 SAVE FIX: existing garages/upgrades/customization can no longer be stripped on load before the full car roster loads.
- 🏎️ MAX authored-car finish now actually shows: side markers, arch liners, gloss B-pillars, sill reflectors.
- 🫧 Bubble Shield/Phase Shift truly block wanted gains (and Phase blocks bust), as described.
- 🌋 Ember Vault reward requires the 3 shards — no driving around the portal.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 136
- 🎨 Settings shows live FPS + render scale so MAX performance is honest and measurable.
- ✨ Particle quality no longer auto-reduces inside your chosen preset — MAX stays MAX until you lower it.
- 🌇 Warmer ground-bounce light for deeper, more natural city shading.
- 🕊️ Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 135
- 🗺️ Minimap now shows north, your current district, and ◆ district-gateway markers.
- 🌈 District gateway beacons pulse so entries are easy to spot at speed.
- ❓ Help explains gateway arches; secret spots stay unmarked.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 134
- 🛡️ Ability timer finite-guard: a corrupted cooldown can never lock your ability forever.
- ⚡ Lower graphics presets trim particles immediately; dynamic resolution no longer yo-yos.
- 🗺️ Minimap ignores malformed multiplayer peer packets instead of blanking.
- 🎨 MAX default unchanged, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 133
- 🏎️ MAX car finish: side markers, dark wheel-arch liners, gloss B-pillars, sill reflectors.
- 🏙️ Near buildings gain downspouts, parapet ledges, address plaques and step lights.
- 🚶 Pedestrians get soft contact shadows + shoe laces; streets gain reflective puddles.
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 132
- 🗺️ District gateway arches + beacons at Void/Sunset/Summit/Neon/Harbor/Palm/Carnival entries.
- ⚡ Ability button shows cooldown progress fill + ready glow (equipped ability never auto-switches).
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 131
- 🛡️ Server hardening: byte-accurate body limits, security headers/CSP, request timeouts.
- ⚡ Game file served from mtime cache with gzip (faster loads, still no-store so updates land).
- ♿ Visible keyboard focus + reduced-motion UI support. MAX graphics unchanged.
- 💾 Saves/accounts/owner code preserved; no game pass.

## Nitroverse Demo — Stage 130
- 🏎️ Curved wheel-arch trim, brake ducts and rounded mirror caps on detail cars.
- 🏙️ Facade fins + window shade shelves + entrance light wash on near buildings citywide.
- 🚶 Pedestrian shoe soles/toe caps, sleeve cuffs, trouser creases and rounded hair.
- 🎨 MAX default, saves preserved, no game pass.

## Nitroverse Demo — Stage 129
- 🌤️ Gradient sky dome with sun/moon, drifting clouds and night stars — depth-safe, cannot cover the city.
- 🌓 Shadow sampling fixed at LOW/MEDIUM/HIGH/ULTRA (lower shadow maps no longer sample stale pixels).
- 🎨 MAX default, Free Roam no score, no game pass, saves preserved.

## Nitroverse Demo — Stage 128
- Stage128 dusk/night headlight road pools.

## Nitroverse Demo — Stage 127
- Stage127 time-of-day lit windows + phase-change city rebuild.

## Nitroverse Demo — Stage 126
- Stage126 multiplayer /state caps + rate limit.

## Nitroverse Demo — Stage 125
- Stage125 sky/frame-clear fix: gl.clear was comment-swallowed; time-of-day sky color unified with fog/reflections.

## Nitroverse Demo — Stage 124
- Stage124 bug fixes: remembered-session pass-gate crash, wheel auto-equip, on-foot collision radius, secret spot 8 cloud strip, carAt future cap, ammo merge, G repeat.

## Nitroverse Demo — Stage 123
- Game-access pass gate removed entirely; login straight to game; accounts/saves/cloud/admin owner code preserved (owner code separate). Rollback: Stage122 package.

## Nitroverse Demo — Stage 122
- Audit + license register + banner refresh. Rollback: Stage121 package.

## Free-resource license register (checked Dec 18, 2026)
- CC0, commercial, no attribution required: Poly Haven (assets only; site text/logo excluded, no scraping), ambientCG, Kenney (logo excluded), cgbookcase.
- Per-asset license required: Sketchfab (CC0/CC BY only; avoid NC/ND/NoAI/Editorial), Freesound (CC0/CC BY only; avoid CC BY-NC/Sampling+), OpenGameArt (prefer CC0; CC BY/OGA-BY need credit; avoid SA/GPL for closed builds), itch.io (no site-wide license; read each pack page + LICENSE.txt).
- Custom terms, commercial in-game OK, no standalone redistribution: ShareTextures, Sonniss GDC bundle (also no AI training), Pixabay Content License (pre-2019-01-09 = CC0).
- game-icons.net: mostly CC BY 3.0 — credit author/game-icons.net if used. Blender: GPL software, output is yours; third-party assets keep their own licenses. Quaternius: most packs CC0, newest under QAL (commercial OK, no credit, no redistributing assets themselves) — check each pack.
- Nitroverse currently ships original procedural code/assets only; no external asset files are embedded. Any future external asset must be logged here with source, license, and attribution before shipping.

## Nitroverse Demo — Stage 121
- PBR clearcoat/PCF/env + spline memoization perf + weapon guards. Rollback: Stage120 package.

## Nitroverse Demo — Stage 120
- Building depth citywide + pedestrian detail + mesh LOD optimization. Rollback: Stage119 package.

## Nitroverse Demo — Stage 119
- Authored mesh generalized to all non-special cars + shTex TDZ P0 fix + cache cap + exact MAX warning. Rollback: Stage118 package.

## Nitroverse Demo — Stage 118

Overnight optimization stage: leaner MAX loft for non-sample cars (~28% fewer triangles, same silhouette), cached City Hatch authored-mesh template replay. Stage 117 approval sample (City Hatch custom mesh + finished downtown block, PBR/shadow maps/reflections, MAX default) preserved. Rollback packages: Stage 117 and Stage 116 in your_files/nitroverse/.

# Nitroverse Demo — Stage 117

## Nitroverse Demo — Stage 117
- Stage117 APPROVAL SAMPLE: City Hatch redesigned (authored-mesh curved body/arches/rims/lights/interior) + one finished downtown block (1,0) + PBR materials, real shadow maps PCF, reflections, post grade. MAX default, manual lower in Settings. Rest unchanged until approval. Rollback: Nitroverse-Demo-Stage116 package.

## Nitroverse Demo — Stage 116
- Stage116 smoother car/pedestrian/building models + natural lighting/depth.

## Nitroverse Demo — Stage 115
- Stage115 P0 sync/input/ammo/collision audit fixes.

## Nitroverse Demo — Stage 114
- Stage114 comment bug fix.

## Nitroverse Demo — Stage 113
- Stage113 shader env/glass/fog.

## Nitroverse Demo — Stage 112
- Stage112 FP tap-to-shoot fix.

## Nitroverse Demo — Stage 111
- Stage111 save merge fixes treasure/character/daily.

## Nitroverse Demo — Stage 110
- Stage110 rounder tree canopies.

## Nitroverse Demo — Stage 109
- Stage109 shader octave + rim light.

## Nitroverse Demo — Stage 108
- Stage108 building pilasters/cornices.

## Nitroverse Demo — Stage 107
- Stage107 texture resolution doubled.

## Nitroverse Demo — Stage 106
- Stage106 smoother car loft/wheels.

## Nitroverse Demo — Stage 105
- Stage105 rooftop detail.

## Nitroverse Demo — Stage 104
- Stage104 shop awnings.

## Nitroverse Demo — Stage 103
- Stage103 HUD ability/speedo overlap fix.

## Nitroverse Demo — Stage 102
- Stage102 ability cooldown HUD.

## Nitroverse Demo — Stage 101
- Stage101 vault traffic/police guard.

## Nitroverse Demo — Stage 100
- Stage100 8th secret hyper spot Aurora Heights.

## Nitroverse Demo — Stage 99
- Stage99 ability ring identity colors.

## Nitroverse Demo — Stage 98
- Stage98 street furniture detail.

## Nitroverse Demo — Stage 97
- Stage97 car premium trim detail.

## Nitroverse Demo — Stage 96
- Stage96 stability finite guards + pedestrian dodge.

## Nitroverse Demo — Stage 95
- 🌧️ Rain overlay canvas + settings toggle, save.settings.rain local+cloud.

## Nitroverse Demo — Stage 94
- 🚁 Helicopter overlay at wanted>=5 chase-only, orbiting + searchlight cone, updateHud-driven.

## Nitroverse Demo — Stage 93
- 🧰 Daily treasure: deterministic daily spot, proximity claim +$5,000, save.treasureDay local+server sanitize, window.__treasure.

## Nitroverse Demo — Stage 92
- 🌇 Time-of-day tint overlay (auto by local hour / day / dusk / night), settings button, save.settings.timeOfDay local+cloud sanitize.

## Nitroverse Demo — Stage 91
- 🏎️ Garage turntable interval (garage-open only, manual hold 20s) + stat delta vs equipped in renderDetail.

## Nitroverse Demo — Stage 90
- 💥 Blast-ability shockwave ring particles (44, capped pool) in useAbility blastFx path.

## Nitroverse Demo — Stage 89
- 🏁 Racing HUD: #scorePanel SCORE/COMBO (chase-only visibility via updateHud), circular conic-gradient speedometer ring (--spd updated at HUD rate).

## Nitroverse Demo — Stage 88
- 🌆 Cinematic dusk lighting: shader sun lowered/warmed, teal-shadow ambient, split-tone grade, wet-road env sheen + sun streaks (material 4), neon emissive boost scaled by uGfx, dusk-blue clear color. Stylized procedural, not photoreal.

## Nitroverse Demo — Stage 87
- 🎨 GRAPHICS SETTING (⚙️ SETTINGS): LOW / MEDIUM / HIGH / ULTRA / MAX, manual + saved in save.settings.gfx (local + cloud sanitize/admin preserve), default MAX for everyone (first-join performance warning with 🎨 GRAPHICS SETTINGS / ✅ KEEP MAX, dismiss remembered in settings.gfxWarnSeen, manual choice remembered in settings.gfxChosen, never auto-lowered). Presets drive render resolution/AA (MAX aaStart 1.3, floor 1.0, hi 1.6, dprCap 1.85 = truly high-res; LOW .68/.55/.78/.8), texture anisotropy (2→16 live), shader uGfx reflections/AO/saturation/texture strength, baked building shadow strength/length, particle cap/scale, snow, alive pedestrians/birds, traffic/building detail distance, static draw radius + vehicle cull, car detail level (1 vs 2) + wheel segments (24→56). Dynamic resolution adapts inside the chosen level only. Switching rebuilds static city + clears garage caches; cloud/login/admin gfx changes apply live via settingsLabels hook.
- 🏎️ Cars smoother/detailed all tiers: front wheels visibly steer (wheel steer transform), panel shut-lines, fog lamps, grille frame/mesh, rear light bar + reverse lamps, exhaust valance, rear bench/headrests/rearview/tint band/drip rails, nitro exhaust flames; detail 2 (HIGH+) dive planes, brake ducts, hood louvers, diffuser strakes, flat underbody, speed active rear flap, tire tread shoulder blocks + center cap + gold caliper, loft 64-pt profile/7 steps, owner crown halo + energy lines. Fixed custom-spoiler TDZ crash (`by` used before declaration).
- 🚶 Pedestrians real models/animation/paths: tapered torso, neck/head/face/hair-or-cap, shoulders/upper+forearm/hands, thigh/shin/shoes, stride+knee+arm swing+bob+lean, clothes variety; paths along sidewalk → crosswalk → far sidewalk; caps 4/8/12/14/16 by level, birds 2→12.
- 💥 Collisions anti-stuck: solver 10 iterations to <0.3 pen, building-corner escape slide when wedged deep. Physics otherwise preserved.
- 🐛 Bug roots fixed: ability equip stamp (abilityEquipAt) newest-wins cloud merge + device-owner re-grant before strip (Owner Everything no longer flips to Shockwave after cooldown/sync); auto-shoot root was canvas click setting gun.hold AFTER mouseup (stuck fire) — hold only on mousedown/physical press, clears on mouseup/pointercancel/pointer-lock exit/blur/hidden/panel/car; flying particles clamped (velocity/size/life/z/distance) + NaN vehicle velocity guard + launchT decay; Police Chase score/leaderboard visible+counting, Free Roam none (headless idle/cooldown/release/blur/touch tested, 0 errors).
- 👑 Owner ability customization (Admin Panel → 🎮 MY GAME): name/icon + Power x0.25-4 / Range x0.25-3 / Duration 3-40s / Cooldown 0-40s sliders, live + saved local/cloud (save.ownerAbility + ownerAbilityAt merge, server sanitize), applies to blasts/pull/nova/god/aura/cash. Internal id stays 'Owner Everything'. Never auto-switch/fire.
- Preserved: Ember Vault, Free Roam no score, Crown Singularity, saves/accounts/Cash, Unlock Everything dynamic, owner-only. Honest limit: stylized procedural WebGL, not photoreal/AAA meshes; MAX is this engine's ceiling. Chromebook/phone play-test final.

## Nitroverse Demo — Stage 86
- 👑 OWNER EVERYTHING = CROWN SINGULARITY (unique premium identity, not a Shockwave recolor): charge-up .45s (shader desaturate/vignette, contracting gold/violet/cyan crown rings, light pillar, crown spikes, inward spiral particles, riser sound) → singularity pull 2.2s (owner black-hole variant R1950, 1.3x pull/1.45x swirl, cars/gifts orbit) → CROWN NOVA (expanding rings+dome, flash, shake 16, 1.35x launch, props flattened in 620, sub-boom + chime arpeggio) → 12s crown aura (halo rings, spikes, orbiting shards, gold motes) with god mode. Screen grade via uFx uniform + #ownerFxScreen DOM vignette (pointer-events none). 10s cooldown; cooldown finishing NEVER auto-switches save.ability (headless-verified).
- 🎨 MAX GRAPHICS (lightweight): shader clearcoat/wet-asphalt/water-sparkle/deeper sky; near traffic (<720) full-detail bodies; all-tier car detail (sunroof/wipers/chrome surround/projector+DRL/sequential tails/two-tone roof/carbon hood Epic+/plate/exhaust/canards/rockers/arch liners/premium interior), brake-light flare + turn signals; river bridges (deck/rails/pylons/cables/banks) in static cache; building cornice/planters/lit sign strips; drifting cloud shadows; Ember Vault rising embers + lava glow; nitro flame cones. Dynamic resolution/PERF caps unchanged for Chromebook.
- Preserved: Ember Vault secret map, Free Roam no score, saves/accounts/Cash, Unlock Everything dynamic, owner-only restrictions. Honest limit: stylized procedural WebGL, not photoreal meshes; Eason Chromebook/phone play-test is final check.

## Nitroverse Demo — Stage 85
- 🌋 SECRET MAP — EMBER VAULT (one fully finished hidden map): 3 ember shards hidden in the city, NO minimap markers, faint glow only within ~720 units. Clues (❓ HELP + update log): carnival wheel / harbor sand / Summit shadow hyper car. All 3 → portal wakes at Downtown plaza corner (150,150) → Ember Vault far SW (basalt/obsidian streets, volcano + lava river + crystal spires + arch gate). Reward cache at volcano base: +$25,000, full hearts, 🌋 EMBER WALKER title. Exit portal returns Downtown. save.secretMap {shards,unlocked,reward,visits} migrate/merge-union/server-sanitize; Unlock Everything grants it (client+server). Secret hyper spots fixed to 7/7 everywhere (Carnival spot was stripped by <6 filters client+server).
- 🕊️ FREE ROAM = NO SCORE: scoreCounts() gate — no tick, smash/explosion/officer score, combo, run, best-save or leaderboard in Free Roam; HUD score/rate/leaderboard hidden, 🕊️ pill shown. Only Police Chase counts. Toggle to Free Roam banks chase best first; toggle to Chase starts fresh run. Admin explicit score set still works (admin action, not gameplay).
- 🧹 Compact UI: homepage title/banner/menu shrunk, slim scroll dock (138px), score/leaderboard/owner badge hidden on homepage, responsive Chromebook breakpoints. Permanent tutorial bottom bar removed → ❓ HELP button + controls/secret-clue panel.
- 🎨 Quality/alive (lightweight baked): longer baked building/tree shadows in static cache, facade brick courses + roof seams in atlas, ember palette/windows in vault, animated traffic-light cycle, sidewalk pedestrians (cap 8), birds (6), waving banners, plaza fountain, pulsing portal/lava/crystals — near-only + LOD + dynamic resolution. Honest limit: stylized procedural WebGL, not photoreal/AAA; Chromebook play-test is final check.


## Nitroverse Demo — Stage 84
- 🔫 Weapon equip fix: equipped gun stays exactly as picked. Root causes: cloud merge always took the cloud copy's weapon (stale Minigun switched you back every sync), pickups auto-equipped new guns, and invalid-equipped fallback was the LAST gun (Minigun/Owner Gun). Now: deliberate-equip stamp (weaponEquipAt) newest wins merge, tie = this device; pickups never switch equipped; fallback = starter Pistol; Unlock Everything preserves equipped (client + server).
- 🎒 Inventory from start: starter Pistol owned by everyone from day one (fresh/migrated/cloud saves). Owned/unlocked weapons equip anytime in Weapon Box or on-foot hotbar — no police pickup needed once owned.
- 🎒 On-foot weapon hotbar UI: 7 slots bottom-center (key number, emoji, name, ammo; locked dimmed), tap or keys 1-7 to equip.
- 👑 Owner Gun best in game: DMG 12 (Minigun 1), rate .03 = 2000 RPM (Minigun 1333), mag 200 (Minigun 120), range 1850, reload .8s, ∞ reserve.
- 📖 Weapon Box how-to-obtain per gun: Pistol starter/sedan-interceptor drop, SMG+Shotgun SWAT, Rifle armored/military, Sniper military, Minigun SECRET Unlock Everything only (no police drop), Owner Gun owner-only.

## Nitroverse Demo — Stage 83
- 📷 Camera glitch fix: player-delta feed-forward (no rubber-band lag), snap on teleport/enter/exit car, smooth building pull-in, gentler shake/head-bob, quantized dynamic-resolution resize (no flicker), pointer-lock spike clamp, tighter far plane (less z-fight).
- ☁️ Cloud signup fix: online signup confirms cloud account + player ID + total cloud accounts; admin list auto-refreshes every 5s; offline-file accounts clearly LOCAL ONLY (never in admin cloud list).
- 🎡 NEW Carnival District (SW, x/y -5200..-8800): connected grid roads, colorful buildings/parks, ferris-wheel landmark + stalls, 7th secret hyper spot, minimap dot, admin teleport + /tp carnival.
- 🎨 Car customization in Garage detail: paint (12), decals/stripes (6), neon underglow (7), wheels (4), spoiler (4) — per owned car, save.custom local + cloud merge (customAt) + server sanitize, garage preview + gameplay.
- 🕊️ FREE ROAM / 🚔 POLICE CHASE toggle on homepage + menu + Settings + HUD label.
- ⭐ Wanted pacing: max +1 star per crime event, one gain per 4s (admin/ability bypass) — no instant ★7.
- 🔫 WEAPONS menu button + 🔫 WEAPONS tab atop Characters + Weapon Box banner; Unlock Everything includes all weapons (owner 7/7, friend 6/6), admin confirm/list/result show weapons.



Full visual + gameplay + server bug audit/fix from Stage 81. Highlights:
ocean gift/pickup spawn freeze fixed; SPACE enter no longer exits on keyup;
officers redeploy from the same car; cloud merge no longer refunds ammo/
hearts or double-counts cash; Unlock Everything (dynamic, auto-upgrades)
no longer grants LIMITED Santa to non-owners; HUD overlap/contact shadows/
wheel rotation/tracers/camera-in-building/snow anchoring fixed; shooting
ray-OBB tire/engine hits + wanted; repair fixes tires/engine; quest/Battle
Pass claim validation; admin session secret unforgeable (random per boot
unless SESSION_SECRET env set); owner/unlockedAll are server-owned flags
(redeem owner code once online via /api/account/owner-verify, or admin
unlock the owner account once, so cloud keeps owner after deploy);
LIMITED blocked from all code/gift paths; roles list owner-only; RNG/wheel
bound to cloud account stored ownership; multiplayer playerId derived from
cloud token; XFF rate-limit spoof fixed; announce boot id. Saves, accounts,
Cash, 132 cars, 28 abilities, Christmas event preserved. Free Render cloud
storage still ephemeral: login on Chromebook first after deploy, then phone.

# Nitroverse — independent original game

100% original code/assets, no Escape Road files. Two versions, both kept:

## 1) Offline solo (always works, incl. school Chromebook)
Open `offline.html` (or Nitroverse-Stage1.html) in Chrome. No internet needed.
Controls: WASD/arrows, SPACE drift, SHIFT nitro, E shockwave, G garage. Touch buttons on mobile.
Driving physics (grip/drift), endless city, lane traffic AI, police chase/wanted/bust,
Custom Cash pickups + crown score, RNG $500, garage with 10 ultra cars, localStorage save.

## 2) Multiplayer (Stage 2)
Open `index.html` (Nitroverse-Multiplayer.html) → 🌐 MULTIPLAYER → CREATE ROOM,
then COPY INVITE LINK and send it to a friend — or share the 6-letter code.
You see each other's cars, name tags, minimap dots and shockwaves live; player
count + room code show at the top. LEAVE returns to solo instantly.

Ways to connect, in order the game tries them:
- **Own server (best):** `node server.js` (Node 18+, zero dependencies), then share
  `http://<computer-ip>:8787/?room=CODE` — same WiFi works immediately.
  For internet play, deploy this folder to any Node host and share that URL + `?room=CODE`.
- **Public relay fallback:** if the page is opened as a file or static hosting,
  the game connects to a public MQTT-over-WSS relay so the same join code works
  across devices with no server. Only car position/name/car choice are sent.

### School Chromebook / GoGuardian
Publishing online does not bypass school filtering — GoGuardian blocks by site,
so an online link may or may not load depending on the school's rules.
If the online page is blocked or the relay can't connect, the game says so and
falls back to solo; just play the offline file instead. Nothing breaks either way,
and both versions stay available. Don't try to bypass school restrictions.

## Files
- `index.html` — multiplayer-capable game (also plays solo offline)
- `offline.html` — Stage 1 offline solo build (untouched)
- `server.js` — multiplayer server (static hosting + room state relay)

Next stages: dealership 25-min rotation, quests/achievements/Battle Pass,
more cars to 96+, districts/secret areas, abilities per rarity.

## Stage 3 (Dec 17 night)
24 cars total (added Omega x2, Secret x3, Glitch x3, EXE x3, Admin Only x3),
🏪 Dealership with 6-car stock rotating every 25 minutes + live countdown
(bought cars permanent), 🎯 Quests (6 quests, exactly $50 Custom Cash each,
claim once), daily login +$250. Deploy: `package.json` + `render.yaml`
included — push folder to Render/Railway/Fly, start `node server.js`,
share the URL + `?room=CODE`. No public hosted link yet (needs host account).

## Stage 7 (Dec 18)
Equal speed: ALL 104 cars share identical max speed (360), acceleration (285),
steering and grip — rarity changes looks/effects only, never speed. Overall pace
reduced significantly and smoothed (calmer accel/braking/reverse, gentler nitro
and drift boost, slower traffic/police). Bigger cars in gameplay with matching
collision radii, taller extruded 3D-city buildings with ground shadows, smooth
lookahead camera with speed zoom, animated premium menu. Live:
https://nitroverse-emrg.onrender.com (push index.html to GitHub main to deploy).

## Stage 8 (Dec 18) — collision physics foundation
Root cause of stacking: traffic was kinematic (position-only, no velocity),
only player↔traffic circle push existed. Now every vehicle (player, traffic,
police) is an oriented-box rigid body: velocity + angular velocity + mass +
inertia, SAT collision, normal/friction impulse at the contact point (offset
hits spin cars), positional de-penetration, 3 solver iterations at 120Hz
substeps — pileups settle instead of merging. Traffic brakes for cars ahead
(gap + lead speed), recovers in reverse if stuck; police ram-then-pin;
shockwave is an impulse, not a teleport; buildings are static OBBs; player
anti-wedge assist. Map: sidewalks/curbs, storefronts, rooftop detail,
parking lots, park paths, stop lines, manholes, elevated diagonal avenues
with rails/pillars. Equal speed for all 104 cars kept (79 MPH top).
Verified headless: head-on, offset spin, 6-car pileup (final overlap 0),
queue braking (stops, gap 155), building impact, 0 page errors.
Live deploy: push index.html to GitHub main (Render auto/manual deploy).

## Stage 9 (Dec 18) — foundation rebuild + secure admin
Renderer rebuilt: daylight oblique city (grass/sidewalk slabs, asphalt texture,
lane dashes, double-yellow, crosswalks, traffic lights), buildings as extruded
volumes (window-grid facades, storefronts, parapet roofs, long shadows),
depth-sorted painter's algorithm (cars pass behind buildings), extruded car
bodies with realistic shadows (no neon underglow), slimmer menu dock,
frame-rate-independent smooth camera with lookahead. No new features.
Secure admin dashboard at `/admin`: token ONLY in server env `ADMIN_TOKEN`
(admin disabled/503 when unset), HMAC HttpOnly SameSite=Strict session,
login rate-limit, audit log, kick/ban/unban/announce/grant, server-side
anti-teleport + state validation. In-game ADMIN panel is locked without a
server session (offline = locked). Set `ADMIN_TOKEN` on Render to enable.
Verified: admin auth flow (401/403/clamps/audit), headless drive 0 errors,
79 MPH equal speed, gameplay video stage9-gameplay.mp4.

## Stage 10 (Dec 18) — MAJOR REBUILD (true 3D)
Renderer replaced: original WebGL engine, perspective chase camera (menu
orbit), sunset 3D city (podium towers with setbacks/annexes, emissive window
grids, neon signs, parks, cone trees, lamps, diagonal avenues + ring
highway ribbons, harbor/lake), detailed 3D car assemblies (sculpted body
slabs, glass cabin, spoiler, mirrors, grille, head/taillights, exhausts,
cylinder wheels with trim hubs, police light bar). New sunset-glass UI,
animated road loading screen, tabbed Admin Command dashboard (Overview /
Custom Cash / Vehicles / Server, live stats; still server-authoritative,
locked offline). Physics (Stage 8 OBB), equal speed 104 cars, saves,
multiplayer, economy unchanged. ~50k verts/frame, DPR cap 1.25, fog.
Verified headless: 0 page errors, 104 cars, 79 MPH gameplay, side-by-side
old/new + video stage10-*. Not live until parent pushes index.html to
GitHub + Render deploy. Honest limit: stylized low-poly 3D, not photoreal
meshes; Chromebook play-test final.

## Stage 11 — Toy City (2026-12-18)
Bright stylized low-poly restyle (original models/code): pastel block buildings,
chunky short/wide cars with big wheels, white bumpers/roofs, clean flat colors,
blue sky, green lawns, round trees, high chase camera. 104 cars, equal speed,
Stage 8 OBB collision physics, secure admin. Live deploy is manual via
GitHub + Render (auto-deploy off).

## Stage 12 — Scale Fix
- Cars ~45% narrower on screen: slimmer/lower proportions, smaller wheels, visual scale 1.22→0.88 (player), physics box 144x76→100x52 matching visuals.
- Chase camera pulled back/raised (430/395→545/505), FOV 0.94→0.82; menu orbit widened. Buildings taller relative to cars.
- Car width now ~53 world units vs 190 road width (~28%, one lane), vs ~98 (~52%) in Stage 11.

## Stage 13 — City Rebuild (2026-12-18)
Noticeable transformation, original code/assets: denser city (block spacing
640→540, road width 190→154, lane centres ±38), narrower two-lane streets
with curbs/edge lines/double-yellow/zebra crosswalks, three building types
(storefronts with awnings/signs/glass, mid-rise apartments with balconies,
setback towers), sidewalk slabs, parks with paths/benches, traffic lights,
cones, smaller trees, sky-gradient + gentler fog. Cars rebuilt longer/lower
with tapered bodies/hoods, raked glasshouse, door lines/handles, wheel-arch
boxes, full taillight bar, plate/exhausts (visual length ~116, width ~49 =
32% of road width). Lower chase camera (back 512/up 392, FOV .88), compact
HUD. Driving calmer/grippier, identical for all 104 cars (max 332 ≈73 MPH,
accel 262, grip 8.6, drift grip 1.35); Stage 8 OBB collision physics kept.
Diagonal avenues removed (they sliced through blocks). Verified by running
the real game script headless in Node with a WebGL capture stub and
software-rasterizing its actual vertices (Chrome headless is blocked by the
Hatch WebGL domain policy): 104 cars, top speed reached 332, ~76k
verts/frame. Not live until parent pushes index.html to GitHub + Render
manual deploy (auto-deploy off), then verify "STAGE 13 · CITY REBUILD".
Chromebook play-test is final.

## Stage 14 — Adjustable camera (2026-12-18)
5 perspectives switchable while driving: CHASE / TOP-DOWN / HIGH / CLOSE /
HOOD (C cycles, Shift+C reverse, 📷 panel buttons). Zoom (mouse wheel /
pinch / - =), height (R/F), distance, orbit angle (drag screen or , .)
via 📷 CAMERA panel sliders; smooth frame-rate-independent transitions,
speed-sensitive chase pull-back, hood cam locked to heading. Settings
saved in save.camera and restored on rejoin; corrupt values sanitized.
?cam=top|high|close|hood|chase deep-links a view.

## Stage 15 — Owner lock + gift redeem + house collision (2026-12-18)
Admin is owner-only: 🔒 ADMIN opens 🎁 REDEEM for non-owners; redeeming
the owner code (hash-verified, code not in file) unlocks 👑 OWNER badge,
admin panel (exact add/remove Custom Cash, unlock all 104, clear wanted —
all persist, work offline) and all cars on that device. 🔒 relock button
for shared devices. Gift codes pay once: NITROVERSE +$500, TOYCITY +$250,
CAMERA +$250; 5 wrong codes lock redeem 60s. Server moderation at /admin
remains token-protected.
House collision fixed: physics box now matches the visible car
(116x49, was 100x52 so noses clipped into walls), full de-penetration
against static houses with 3 solver passes (corners), and collision now
mirrors rendering — plaza houses collide (previously layout-road
exemption let cars drive through them), undrawn layout-road blocks are
no longer invisible walls. Verified headless: head-on at top speed max
penetration 0.2 units, speed 332->31 on impact, plaza + corner same.
Not live until parent pushes index.html to GitHub + Render manual deploy
(auto-deploy off), then verify "STAGE 15 · OWNER LOCK". Chromebook
play-test final.

## Stage 16 — Accounts
Mandatory local login/sign-up (per-account saves; first account imports Stage 15 progress), full admin (cash set/add/remove, unlock cars/abilities, teleport, wanted, announce/kick/ban/unban/grant via secure server session, settings), collision shake decays smoothly, police spawn on roads facing player, equal speed slightly faster (368, all 104 cars).

## Stage 17 — City Fix
Fixes from Eason's ultrawide photo (bare green blocks, blue band at bottom):
buildings/sidewalks/trees now render on EVERY block — layout zones (harbor
x>5250, ring highway, lake loop) previously deleted whole districts, and
house collision now matches rendering everywhere. Canvas resize syncs both
width AND height (height-only resize/maximize previously left a stale canvas
with blue body showing below), #gl is 100vw/100dvh, ground plane enlarged
(R*6) so sky-blue never shows below the horizon, draw radius 1780->2100 for
ultrawide edges. Verified headless: buildings present at spawn/harbor/ring/
lake/far NE/SW, height-only resize syncs canvas. Not live until parent
pushes index.html to GitHub + Render manual deploy, verify "STAGE 17 · CITY
FIX". Chromebook/ultrawide play-test final.

## Stage 18 — Smaller Cars (2026-12-18)
Gameplay cars ~22% smaller: player/police/peers scale .82->.64, traffic
.78->.61 (2D fallback and name tags shrunk too). Physics boxes shrunk to
match visuals (player 112x48->88x36), traffic AI corridor, police pin/bust
radii, pickup radius and hood camera adjusted. Verified headless: car
width 38.4, drives to 368, crash with zero final overlap, 104 cars kept.

## Stage 19 — Wide Roads (2026-12-18)
Bigger roads: width 154->216, block spacing 540->620 (buildings keep their
size), lane centres +-38->+-54, wider crosswalks; smaller Stage 18 cars
kept, so a car is now ~36% of a lane. Police are escapable: police top
speed 218+15/star (max ~293) vs player 368, spawns farther out
(980-1300) with slower reinforcements (cap 5); breaking >620 from the
nearest police drops wanted stars one by one (progress decays slowly,
far police despawn). 🎒 BACKPACK menu button opens Ability Wheel/Backpack;
the equipped ability now actually works (Turbo Boost, Quick Repair,
Bubble Shield, Cash Magnet, Time Freeze, Ground Pound, Void Explosion,
Reality Break, Shockwave) and the ability button shows its name.
🎁 GIFT / REDEEM button kept (gift codes pay once, owner code unlocks
admin). Verified headless: road 216, wanted drops when far, Turbo/Repair
work, gift +$500 once, drives on wide road. Not live until parent pushes
index.html to GitHub + Render manual deploy (auto-deploy off), then verify
"STAGE 19 · WIDE ROADS". Chromebook play-test final.

## Stage 20 — Cooler Cars + Lighting (2026-12-18)
Higher graphics/color/lighting: WebGL shader now does per-face sun +
hemisphere ambient + specular sheen (screen-space derivatives), saturation/
contrast/vibrance grade, warm horizon fog, richer sky/building/road colors,
DPR cap 1.5->1.75. Cooler cars (player/peers/police full detail, traffic
lighter for perf): neon underglow strips (brighter Godly+), racing stripes
nose/roof/tail, two-tone lower body, carbon splitter + diffuser fins, hood
scoop, fender flares, side blades, LED DRL blades + projector dots,
segmented tail LEDs, quad exhausts, bigger GT wing with endplates, shark
fin, SUV roof rails/bull bar, F1 front wing/halo, lux chrome grille, tier
effects (Admin crown spikes, Glitch pixel cubes, EXE horns, orbiting energy
shards Celestial/Godly/Omega/Void/Secret). Wheels rebuilt: 18-seg tread
blocks, sidewalls, polished rim lip, 6 trim spokes, hub, red calipers.
Preserved: 104 cars, equal speed, wide roads, accounts, owner admin/redeem,
camera, multiplayer, saves. Verified: JS/server syntax OK, local server
/health OK serving Stage 20, actual car geometry rasterized headless
(stage20-cars.png). Not live until parent pushes index.html to GitHub +
Render manual deploy (auto-deploy off), verify "STAGE 20 · COOLER CARS".
Chromebook play-test final (shader derivatives + DPR perf).

## Stage 21 (Dec 18) — ability fixes + 130 cars + higher-detail models
Ability bugs fixed: Shockwave back in wheel/backpack/admin-unlock (was
unobtainable), weighted rarity odds (Common 60% … Secret 1.5%, was uniform),
corrupt/unowned equipped ability sanitized to Shockwave, equip validates
ownership, full-collection spin no longer charges, E no longer fires while
typing in inputs or with panels open (and ignores key repeat), no-effect
Quick Repair/Cash Magnet/Turbo no longer eat cooldown, Reality Break picks a
clear destination (no teleport into buildings/traffic), blast hits exact-
overlap cars and spins by offset, only blast abilities send multiplayer
shockwave. Also fixed save sanitize clamping equipped/owned cars to the
starter 24 (high-index cars were lost on reload).
+26 cars (2 per tier, indices 104-129 appended, old saves untouched) = 130
total, equal speed all. Server car clamp 103 -> 129.
Higher-detail gameplay car model: panel gaps, door handles, shoulder/hood
creases, hood vents, grille mesh, intake fins, glasshouse pillars, interior
seats/dash, mirror glass, arch lips, sill trim, badges, plate frame,
reflectors, roof seam, rear louvres.
Verified headless (Node harness, real game script): 130 unique cars, 13 tiers,
equal stats, old save car 103 preserved, ability sanitize/equip/spin/repair/
magnet/reality-break/panel-block, driving. Not Chromebook-tested.
Deploy: push index.html AND server.js to GitHub main + Render manual deploy.

## Stage 22 (Dec 18) — texture quality: cars + city
Real procedural texture atlas (1024px, 16 materials, generated on canvas,
no external assets): grass, concrete joints, animated water, asphalt with
speckle+cracks, brick/panel facades, roof gravel, glass streaks, awning
fabric, leaves/blossom, bark, metallic paint flake, carbon weave, tire
tread chevrons, brushed chrome, emissive lens grid. Vertex format now
pos+color+material; shader samples the atlas with world-space planar UVs
per material + fresnel clearcoat (paint) / glass reflection, Blinn
specular, contact AO, Stage 20 color grade/fog kept.
Cars: carbon roof panel, pinstripe, chrome window surround, segmented
wheel-arch trim arcs, front canards, skirt fins, headlight ribs, exhaust
dark cores, tow hook, plate bars, steering-wheel rim, seat stitching,
tire lettering dots. Garage 2D detail: paint flake sparkle, gloss band,
carbon-weave skirt.
City: window frames/mullions, AC units, balcony rails, stone base trim,
entrance door+canopy, parapet, rooftop water tower/antenna+beacon, solar
panels, sign letter blocks, asphalt patches, tar seams, manholes, lane
reflector dots, sidewalk joints, red/white curb paint, hedges with
flowers, hydrants, street signs, lamp arms, tree branches/second canopy.
LOD: traffic wheels + far trees simplified; ~140k verts/frame headless.
Verified: JS/server syntax OK, Node harness runs real script (130 cars,
atlas 1024 + mipmaps, 16 materials in frame, texture+fresnel in shader),
software-rasterized proof from actual geometry (stage22-gameplay/closeup/
side-by-side; raster texture shading is an approximation of the shader).
Not Chromebook-tested — play-test final (texture shader + vert count).
Deploy: push index.html to GitHub main + Render manual deploy (server.js
unchanged from Stage 21), verify "STAGE 22 · TEXTURE QUALITY".

## Stage 23 (Dec 18) — Realistic Cars
Lofted rounded body shells + glasshouse per body type (super/gt/lux/suv/
wedge/f1: nose taper, hood slope, wide rear haunches, fastback tail),
environment-reflection paint/glass/chrome in the shader (sky/ground env
+ sun glint), natural color grade, 28-segment tires with drilled brake
discs, split spokes and lug nuts. Neon underglow/stripes/scoop toned
down to high tiers / sporty bodies for a cleaner realistic look.
130 cars, equal speed, accounts/admin/camera/multiplayer preserved.

## Stage 24 (Dec 18) — Road Quality + Smooth AA
Road: texture atlas 1024->2048 (512px tiles), anisotropic filtering
(up to 16x, guarded) so asphalt stays sharp at grazing angles, richer
asphalt tile (tonal blotches, fine aggregate + stone chips, oil stains,
branching cracks, tar-snake sealant), larger texture period (less
tiling), neutral asphalt tone (was dark blue), worn wheel-track lanes,
gutter strips, raised concrete curbs, worn textured paint markings,
stop lines, lane arrows, drain grates, crack polylines, oil discs,
patch tar borders, detailed manholes.
Car pixel smooth AA: adaptive supersampling (SSAA) on top of WebGL
MSAA — renders 1.5x CSS pixels on DPR-1 screens, auto-scales
1.0-1.75x by measured frame time (cap 2.6x total), browser downscales
smoothly; garage car canvases 420x220->840x440 and detail canvas
980x620->1470x930 for smooth 2D car art.
130 cars, equal speed, accounts/admin/camera/multiplayer preserved.
Verified headless: JS/server syntax OK, real script 130 cars, atlas
2048+mipmaps, ~177k verts/frame, AA canvas 1920x1080 at 1280x720 CSS
(1.5x), software-rasterized proof stage24-gameplay/side-by-side.
Not Chromebook-tested — play-test final (SSAA perf auto-scales down).
Deploy: push index.html to GitHub main + Render manual deploy
(server.js unchanged), verify "STAGE 24 · ROAD QUALITY + SMOOTH AA".

## Stage 25 (Dec 18) — Clear Road + Tree Collision
Road clearer/sharper: dedicated 1024px asphalt texture drawn at native
resolution (Stage 24 atlas tile was 256-detail stretched to 512) on its
own texture unit with REPEAT wrap (no atlas inset/mip bleeding),
anisotropic up to 16x, negative mip bias (-1.0 road / -0.45 atlas),
highp fragment precision where available (world-space UVs were losing
precision at mediump), finer asphalt grain (tile ~71u vs ~133u), darker
asphalt for contrast, and crisp flat-material markings (edge lines,
double-yellow, crosswalks, stop lines, arrows were concrete-textured
and muddy) in brighter white/yellow, slightly wider. SSAA stronger:
starts 1.75x, adaptive 1.25-2.0x, cap 3.0x total.
Tree hit fix: trees were render-only — cars drove through trunks and
canopy pixels clipped/disappeared. collideTrees() now collides player/
traffic/police with trunk-sized static OBBs at the exact deterministic
tree positions the renderer draws (park + corner trees), same solver
as houses, green leaf burst on hit.
130 cars, equal speed, accounts/admin/camera/multiplayer preserved.
Verified headless: JS/server syntax OK, real script 130 cars, road
texture 1024 + mipmaps, AA canvas 2240x1260 at 1280x720 CSS (1.75x),
tree-collision grid test in a park block (hits push car out, finite),
software-rasterized proof stage25-gameplay/side-by-side.
Not Chromebook-tested — play-test final (SSAA auto-scales down).
Deploy: push index.html to GitHub main + Render manual deploy
(server.js unchanged), verify "STAGE 25 · CLEAR ROAD".

## Stage 26 (Dec 18) — Smooth Gray Road
Eason said Stage 25 looked "the exact same" and asked for a clear road
like the photo: smooth gray with crisp lines. Road rebuilt visibly
different: clean smooth light-gray asphalt (dedicated 1024 texture
redrawn pale/uniform with fine subtle grain, no slab joints, cracks,
oil, patches, manholes or drain clutter geometry), thick crisp white
edge lines, crisp double-yellow center, wider crosswalk bars, arrows
and stop lines kept. SSAA starts 2.0x (adaptive 1.25-2.25, cap 3.25)
for sharp line edges. 130 cars, equal speed, accounts/admin/camera/
multiplayer/tree collision preserved. Verified headless: real script
130 cars, ~169k verts/frame, AA canvas 2560x1440 at 1280x720 CSS,
side-by-side proof stage26-side-by-side.png (software-rasterized from
actual geometry; texture shading approximates the shader).
Not Chromebook-tested — play-test final.
Deploy: push index.html to GitHub main + Render manual deploy
(server.js unchanged), verify "STAGE 26 · SMOOTH GRAY ROAD".

## Stage 27 (Dec 18) — Darker Road + Police Quality
Road color darker (Eason: Stage 26 smooth gray was too light): dedicated
1024 asphalt texture redrawn darker (#646b76 base, darker grain/chips/
stones, was #9aa1ab) and road vertex color [.66,.69,.74] -> [.47,.50,.55],
lane shading [.60,.63,.69] -> [.41,.44,.49]. Smooth clean surface and
crisp white edge / double-yellow / crosswalk lines kept — they pop more
on the darker asphalt. Title tag fixed (still said Stage 25).
Police cars higher quality (was 2 light boxes + white band): segmented
light bar (dark housing/mounts, 3 red + 3 blue alternating pods, clear
takedown centre, flashing roof spill), white door panels with navy stripe
+ gold pinstripe, POLICE pixel letters on both doors (run-length merged),
gold badge, A-pillar spotlights, front push bumper, rear red/yellow
chevron panel + flashing rear strip, white roof, black hood/trunk,
roof antenna. 130 cars, equal speed, accounts/admin/camera/multiplayer/
tree collision preserved. Verified headless: real script 130 cars,
~190k verts/frame with police on screen, stride-7 buffer, tree collision
still passes, software-rasterized proof stage27-gameplay/police/
side-by-side (texture shading approximates the shader).
Not Chromebook-tested — play-test final.
Deploy: push index.html to GitHub main + Render manual deploy
(server.js unchanged), verify "STAGE 27 · DARK ROAD + POLICE".

## Stage 28 (Dec 18) — Smooth Police (reference-style, original)
Eason sent a Prison Life police-car reference and said no pixel, hyper
smooth. Police rebuilt as an original black-and-white sedan (lux body,
was SUV): black hood/trunk/fenders, white doors + roof, thin blue stripe,
red/blue light bar, silver hub wheels, clean body (generic sporty detail
clutter suppressed on police). POLICE door lettering is now smooth curved
vector strokes with round joints (arc-segmented P/O/C bowls) — the Stage 27
3x5 pixel-block letters and pixel chevrons are gone. Hyper-smooth bodies:
loft() now Catmull-Rom interpolates sections (5 steps) with a 48-point
rounded profile (was 15-point facets), tires 40 segments (was 28), so
silhouettes curve instead of stepping. 130 cars, equal speed, accounts/
admin/camera/multiplayer/tree collision/dark road preserved.
Verified headless: real game script runs in Node harness, 130 cars,
~205k verts/frame finite, JS + server.js syntax OK, software-rasterized
proof stage28-police/gameplay (painter-sort approximates depth buffer;
real WebGL + SSAA should look smoother). Not Chromebook-tested.
Deploy: push index.html to GitHub main + Render manual deploy
(server.js unchanged), verify "STAGE 28 · SMOOTH POLICE".

## Stage 29 (Dec 18) — Real Lighting (engine work, no screenshots)
Eason: stop sending low-graphic photos, put actual work in. Renderer
upgraded at the engine level instead of more surface detail:
- Per-vertex smooth normals (stride 7->10): lofted car bodies/glass,
  wheel treads and tree canopies shade smoothly; flat derivative
  normals (the faceted/pixel look) are gone.
- Real directional sun shadow mapping: 2048px packed-depth shadow map
  (no extension needed), PCF 3x3, slope bias + normal offset,
  texel-snapped ortho frustum following the player. Buildings, trees
  and cars cast real shadows on roads/grass; fake blob shadows removed.
  Sky dome excluded from casters; link/FBO failure falls back to no
  shadows instead of breaking.
- Procedural sky dome: gradient, warm horizon, sun disc + glow,
  drifting value-noise clouds.
- ACES filmic tonemap shoulder blended into the color grade.
- Perf: traffic loft LOD (24pt profile/2 steps vs hero 48/5) and
  far-building window LOD cut geometry ~437k -> ~203k verts/frame,
  so the shadow pass fits Chromebook budgets better.
Verified: Node harness runs the real game script with stubbed DOM/WebGL:
shadow+main draws alternate (sky excluded from depth pass), all verts
finite, sampled normals unit length, shaders contain shadow/sky/smooth
normal code and no derivative normals. JS + server.js syntax OK.
Not Chromebook-tested; Eason's play-test is final, especially shadow
acne/peter-panning and SSAA+shadow performance.
Deploy: push index.html to GitHub main + Render manual deploy
(server.js unchanged), verify "STAGE 29 · REAL LIGHTING".

## Stage 30 (Dec 18) — Bigger Map
Eason: "Way better now expand the map and how many storage". Named city
expanded from districts ending ~4320 to about +/-12400: 8 new outer
districts (Harbor City, Palm Coast, Summit Peaks, Neon Bay, Aurora
Heights, Coral Bay, Eclipse City, Marina District) with district toasts,
grass tints, building height/palette/park-density per zone, admin
teleports to all of them, and minimap ring/diagonal/district markers.
New drivable outer ring highway at radius 7600 and diagonal avenues
from radius 3600 to +/-11200 — ribbons actually drawn now (the old
ring/diagonal points were computed but never rendered), with buildings
and park trees cleared from the corridors so there are no invisible
walls. East harbor coast: sand + water blocks past x~10800, no
buildings/trees there. Traffic/police/pickups already spawn around the
player anywhere; server position clamp +/-20000 already covers the
bigger map (server.js unchanged). 130 cars, equal speed, accounts/
admin/camera/multiplayer/tree collision/shadows preserved.
Verified headless: real game script in Node harness — 130 cars, all
outer zones resolve, ring corridor blocks cleared 120/120, coast has
no building, renders finite verts downtown/ring/diagonal/harbor/
Palm Coast/Eclipse (~206k-236k verts), driving works in Harbor City,
JS + server.js syntax OK. Not Chromebook-tested; play-test final.
Storage: index.html/offline.html ~215KB each, Stage30 zip ~160KB,
whole editable project under 0.5MB, browser save only a few KB.
Deploy: push index.html to GitHub main + Render manual deploy
(server.js unchanged), verify "STAGE 30 · BIGGER MAP".

## Stage 31 — Blue Screen Fix
- Root cause: shadow-map texture stayed bound to texture unit 2 while the
  depth pass rendered into it (WebGL feedback loop). On Eason's Chromebook
  the shadow map came back black, so the whole home screen was in shadow —
  only blue hemisphere ambient + fog showed.
- Fix: unbind shTex before the depth pass, rebind after; shader guards
  against a black shadow map (sd<0.001 = lit) and shadows now have a
  0.38 floor so they can never kill the sun entirely.

## Stage 33 — Performance + 17 Abilities (includes un-deployed Stage 32 perf)
- Why laggier: SSAA started at 2.0x (4x screen pixels + MSAA), 2048px
  shadow map re-rendered every frame with 9-tap PCF, and ~216k verts
  rebuilt in JS + re-uploaded every frame (triN push = 59% of frame JS),
  plus backdrop-blur HUD over WebGL on a Chromebook GPU.
- Fix: dynamic resolution starts native 1.0x, drops fast to 0.8x when
  frames are slow, rises slowly to 1.3x cap (total cap 1.6x); shadow map
  1024px + 4-tap PCF, casters only; static city geometry cached in its
  own GPU buffer (rebuilt only after moving 520 units, +620 margin);
  direct Float32Array vertex writes; no backdrop-filter; anisotropy 8;
  police/peer hero detail only when near; minimap every 3rd frame.
  Harness render JS: ~114ms -> ~11-18ms/frame (this VM). Visuals kept:
  shadows, textures, 130 cars, bigger map.
- 17 abilities (was 9): + Drift Master (5s slide), Lightning Storm
  (zap/slow/spin nearest 5), Phase Shift (3s ghost through cars/
  buildings/trees), Gravity Pull (pull cars+cash in), Meteor Strike
  (blast ahead +$50), Divine Judgement (clear wanted+shield+repair
  +$50), Shadow Mode (6s police lose you, wanted decays), Omega
  Overdrive (5s top speed 540 + shield). Wheel weights sum to 100
  (Common 46 / Rare 17 / Epic 15 / Legendary 8 / Mythic 4 / Godly 5 /
  Void 3.5 / Omega 1 / Secret 0.5), backpack shows all 17 with locked
  ones greyed, admin unlock-all covers all 17, old saves preserved.
  No-effect uses (full repair, no targets, already active) don't eat
  cooldown. Reality Break now tries side-step spots if forward is blocked.
- Verified headless (real game script, Node harness): all 17 abilities
  fire with real measured effects + cooldowns (21/21 checks incl.
  no-cooldown-on-no-effect, phase no-collision, overdrive speed kept),
  130 cars, renders finite verts in all districts, JS + server.js
  syntax OK, index/offline identical. Not Chromebook-tested — Eason's
  play-test is final for FPS feel.
- Deploy: push index.html to GitHub main + Render manual deploy
  (server.js unchanged), verify "STAGE 33 · PERFORMANCE + 17 ABILITIES".

## Stage 34 — RNG Luck Fix
- Car RNG bug: win picked uniformly from all locked cars (ADMIN ONLY as
  likely as COMMON); cash prizes uniform [100,250,750,1500] averaged $650
  on a $500 roll (infinite money); no pity; charged even when all owned.
- Now: rarity-weighted tiers (Common 34 / Rare 24 / Epic 16 / Legendary 10 /
  Mythic 6 / Godly 3.5 / Celestial 2.5 / Void 1.8 / Omega 1.2 / Secret 0.6 /
  Glitch 0.25 / EXE 0.1 / Admin Only 0.05, renormalized over tiers with
  locked cars), 40% car chance, weighted cash prizes (avg $265), pity:
  car guaranteed by 8th roll, Legendary+ by 40th (counters saved per
  account), no charge when all 130 owned. Toast shows tier + pity count.
- Ability Wheel: rolls only among unowned abilities (weights renormalized)
  — no more duplicate-refund spins late game.
- Verified: 200k-roll Monte Carlo matches weights per tier, rare-pity pool
  Legendary+ only, prize avg $265, JS + server.js syntax OK, local /health
  OK serving Stage 34. Not Chromebook-tested.
- Deploy: push index.html to GitHub main + Render manual deploy
  (server.js unchanged), verify "STAGE 34 · RNG LUCK FIX".

## Stage 35 — RNG Machine
- Clicking 🎲 RNG now opens a full RNG machine page (original CSS machine,
  inspired by Eason's photo): teal gift-pattern backdrop, blue/yellow
  machine with two windows (tier + CAR/CASH), big red ROLL $500 button,
  coin slot, two dispenser trays (car canvas / cash), yellow name bar
  showing the player name, then the won car + tier.
- Roll animation: windows cycle tiers, machine shakes ~1.5s, winning tray
  lights up; car wins draw the actual car in the tray and equip it.
- Exact Stage 34 odds/pity preserved (40% car, rarity weights, pity 8/40,
  weighted cash prizes, no charge when all 130 owned or cash < $500).
  Outcome is charged+granted at button press; double-clicks and closing
  mid-animation can't dodge or double a roll. ?rng deep link opens it.
- Verified headless: panel opens, pity roll charges exactly $500 once,
  grants+equips car, double-click blocked, reveal lights car tray and
  updates name bar, insufficient/all-owned charge nothing; Stage 34
  Monte Carlo still matches weights; JS + server.js syntax OK.
  Not Chromebook-tested — Eason's play-test final.
- Deploy: push index.html to GitHub main + Render manual deploy
  (server.js unchanged), verify "STAGE 35 · RNG MACHINE".

## Stage 36 — Easy Admin + slash commands
Admin panel rebuilt in plain language: HOME (stats + quick buttons + slash-command bar), MY MONEY (amount chips + live preview of ADD/TAKE AWAY/EXACTLY), UNLOCK, PLAYERS (tap-a-name player picker, own gift amount, kick/ban/unban explained), MY GAME (teleport, police stars, ON/OFF switch labels, repair). Slash commands: /gift NAME AMOUNT, /cash AMOUNT|set AMOUNT, /announce MSG, /kick|/ban|/unban NAME, /wanted 0-5, /clear, /unlock, /tp PLACE, /help. Player names resolve against current room peers. Owner-only as before; server actions still need /admin login.

## Stage 37 — Blue Fix + Owner Pass
- Blue map root fix (Stage 35 still all-blue on Eason's Chromebook): the main
  fragment shader still enabled GL_OES_standard_derivatives even though
  derivatives were unused since Stage 29 smooth normals, and the program was
  never link-checked — a shader that fails on that GPU leaves an invalid
  program and every frame is just the blue clear color. Extension removed;
  program is now link-validated with a simple lit fallback shader (no
  shadow/sky/texture-bias) so the map always renders.
- Sky dome now draws first with depth-write off (was drawn after the city in
  the dynamic buffer), so sky can never paint over the map.
- Shadow map is read back once after the first depth pass; if it comes back
  black (broken packed-depth FBO on that GPU) shadows disable themselves
  instead of washing the scene. Shadow floor 0.38→0.58, neutral ambient
  (was blue), fog starts farther (2700) with lower max (0.42) and less
  saturated fog color, texture bias args removed (anisotropy keeps sharpness).
- Owner pass after login: the owner unlock is now device-level
  (localStorage `nitroverse_owner_device_v1`), matching the "on this device"
  copy. Before it lived only in one account's save, so logging into another
  account lost the pass. Redeem sets it, relock clears it, old per-account
  owner saves still work.
- Verified: both JS scripts + server.js syntax OK, owner-pass login/relock
  simulation PASS, local server /health OK serving Stage 37. Not
  Chromebook-tested — Eason's refresh is the final check. If still blue,
  `__stage37.mainShaderOK()` / `__shadowBlackFrac` in console say which path.
- Deploy: push index.html to GitHub main + Render manual deploy
  (server.js unchanged), verify "STAGE 37 · BLUE FIX + OWNER PASS".

## Stage 38 — RNG redesign (server rolls, true rare odds)
- True per-roll odds displayed in-game and at GET /api/rng/odds: Cash 55%,
  Common 22%, Rare 11%, Epic 6%, Legendary 3%, Mythic 1.5%, Godly 0.8%,
  Celestial 0.35%, Void 0.2%, Omega 0.08%, Secret 0.04%, Glitch 0.02%,
  EXE 0.01%, Admin Only 0% (never from RNG). No pity, no hidden boosts,
  no renormalization — a rolled tier you already completed pays cash.
- Online rolls are decided by the server: POST /api/rng/roll (crypto RNG,
  idempotent rollId, 40/min/IP rate limit). $500 charged only when a result
  arrives; reward granted + saved before the reveal animation. Offline file
  rolls locally with the identical table and labels itself offline.
- Cinematic reveal: decelerating rarity reel, suspense glow in the true
  rarity color, particles, tier-specific reveal themes (Godly/Celestial/
  Void/Omega/Secret/Glitch/EXE/Admin), WebAudio ticks + reveal chords.
- Verified: 1,000,000-roll Monte Carlo matches the table (Admin 0 drops,
  0 duplicates); exploit test (owns all but EXE) keeps EXE at ~0.01%.

## Stage 39 — Ability Wheel fix + road gifts
- Ability Wheel was broken like the old car RNG: base weights made high
  tiers too easy (VOID 3.5%, OMEGA 1%, SECRET 0.5%) and Stage 34
  renormalized over UNOWNED abilities, so odds secretly inflated as you
  collected (own all but SECRET = 100% SECRET); displayed odds never
  matched actual odds, and spins were client-side Math.random.
- Now TRUE per-spin odds (sum 100%), displayed in the wheel panel and at
  GET /api/wheel/odds: Common 40%, Rare 25%, Epic 16%, Legendary 9%,
  Mythic 5.5%, Godly 2.8%, Void 1.1%, Omega 0.4%, Secret 0.2%. No pity,
  no hidden boosts, no renormalization — a rolled tier already complete
  pays a cash prize ($250–$5,000) instead. No duplicate grants.
- Online spins are server-decided: POST /api/wheel/spin (crypto RNG,
  idempotent spinId, 40/min/IP). Offline file rolls locally, same table,
  labeled offline. Charged only when a result arrives; grant persisted
  before the reveal animation; replayed spinId never double-charges.
- Price: 🎄 HOLIDAY DISCOUNT $2,000 → $1,788 per spin (label in panel +
  button; server price 1788).
- 🎁 Road gifts: road pickups are now gift boxes (body/lid/gold ribbon/
  bow, 4 colors) worth exactly $50 Custom Cash each (was $25/$50/$100
  cash crates); collect toast "+$50 🎁 Road Gift".
- Verified: 1,000,000-spin Monte Carlo of the real server function matches
  the table; exploit test (owns all but SECRET) keeps SECRET at 0.206%
  over 200k spins (was 100%); all-owned = 0 duplicate grants; live local
  server odds/spin/replay-idempotency OK; both client scripts + server.js
  syntax OK; index/offline identical. Not Chromebook-tested.
- Deploy: push index.html AND server.js to GitHub main + Render manual
  deploy, verify "STAGE 39 · ABILITY WHEEL + ROAD GIFTS".

## Stage 40 — Premium backpack redesign
- The backpack was plain margin-stacked buttons under the wheel. Now it is a
  proper collection screen inside the same panel (🎡 WHEEL / 🎒 BACKPACK
  tabs scroll between them; the BACKPACK menu button scrolls straight to it).
- Equipped/selected hero card: big rarity-glow icon, rarity pill + true drop
  %, plain-English description, cooldown / duration / power chips, E-key hint,
  EQUIP button or "spin to unlock" for locked previews, ready/cooldown state.
- All 17 abilities as rarity cards: icon ring in tier color, name, rarity +
  drop %, description, power bar, cooldown/duration, equipped badge/glow,
  locked cards greyed with 🔒 (tap to preview in the hero, never equips).
- Collection header: owned count, gradient progress bar, per-tier completion
  chips (e.g. VOID 1/2), filters ALL / OWNED / LOCKED / each rarity.
- Ability metadata (icon/description/cooldown/duration) mirrors useAbility()
  exactly; power is display-only. No gameplay, odds, price ($1,788 holiday),
  server spin, or save-format changes — old saves load unchanged.
- Verified: both client scripts + server.js syntax OK, no duplicate ids,
  index/offline identical, DOM-stub test of the real renderPack/equip/filter/
  locked-preview code 13/13 PASS, local server /health OK serving Stage 40.
  Not Chromebook-tested — Eason's play-test is final for layout/feel.
- Deploy: push index.html AND server.js (Stage 39 wheel endpoint) to GitHub
  main + Render manual deploy, verify "STAGE 40 · PREMIUM BACKPACK".

## Stage 41 (Dec 18) — Blue Fix + Update Log + Save Keeping
Map still blue on Eason's Chromebook after Stage 31/37, so the risky render
features were removed from the path entirely: no shadow-map sampling (depth
pass disabled), no sky-dome geometry (sky = clear color), no blue fog (faint
neutral haze only), texture samples unconditional (sampling inside
non-uniform branches is undefined on some Chromebook GPUs), neutral ambient,
opaque canvas (alpha:false). Runtime blue self-check samples the real frame
at frames 45/150; if >82% blue-dominant it auto-switches to the simple
vertex-color shader (graphics safe mode). Update log: 📰 UPDATES menu button
with NEW badge, auto-shows once per update after login, entries Stage 41→1.
Save keeping: storage keys never change, migration only adds missing fields,
pre-update raw backup snapshot (nitroverse_backup_v1), per-account backup on
every persist, autosave every 10s + pagehide/visibilitychange, export/import
save JSON in the update log (import cannot grant owner). Server.js unchanged
(still carries Stage 38/39 roll/spin endpoints — push both files).

## Stage 42 (Dec 18) — Playable Map Fix
Eason reported the map fully black on Stage 41 (blue before that). Playable
first, root-cause hardening so no single GPU quirk can blank the map:
fragment-shader preprocessor directive is now literally first (a leading
comment before #ifdef can break compilation on strict drivers, silently
dropping to fallback); texture multiplier floored at 0.62 so a black /
incomplete texture can never blacken textured surfaces; normal-length guard
(normalize of a zero normal is undefined and renders black/NaN on some
GPUs) in both shaders; brightness floor (col >= base*0.42); atlas 2048->1024
and road texture 1024->512 (less memory, safe sizes); WebGL context
attribute fallback chain + context-lost/restored handling; frame self-check
now triggers graphics safe mode on >82% blue OR >82% black; update log no
longer auto-opens over the map (NEW badge only). Saves/accounts/odds/prices
unchanged (NV_STAGE=675, migration still add-only). Server.js unchanged
(still carries Stage 38/39 endpoints — push both files).
Verified: 3 client scripts + server.js syntax OK, FS/FS_SIMPLE extracted and
asserted (directive first, normal guard, texture/brightness floors), no
duplicate ids, index/offline identical, local server /health + Stage 42 page
+ RNG odds OK. Not Chromebook-tested — Eason's refresh is the final check;
console __stage42.mainShaderOK()/safeMode()/blackFrac()/maxTex() diagnose.
Deploy: push index.html AND server.js to GitHub main + Render manual deploy,
verify "STAGE 42 · PLAYABLE MAP FIX".

## Stage 43 (Dec 18) — Pass + Exit Car + Police + Cloud Accounts
Bundle of Eason's requests:
- Game pass gate after login (hash only in file; wrong tries lock 30s after
  5). Pass is entered every fresh entry; logout button on the gate.
- Tap SPACE (or F / touch button) to get out of the car and walk (WASD,
  SHIFT run); walk up to any car (own/traffic/police) and tap SPACE to
  get in. Taking a traffic/police car adds a wanted star + siren chirp.
  Holding SPACE while driving still drifts. Parked cars persist in-world
  (cap 14), collide, show on minimap; pedestrian 3D model + enter hint.
- Police noticeable: 2 patrol cars always drive the city even with 0
  stars (join the chase when wanted; reinforcements closer/faster, cap
  wanted+2 max 6, top speed still escapable). HUD pill with direction
  arrow + distance (red pulsing when chasing), pulsing red/blue minimap
  markers, flashing beacon pillar + roof/ground glow on police cars.
  Bust only counts while wanted (patrols never bust you at 0 stars).
- Dealership stretched fix: #dealerCars had no grid (cards full-width,
  840x440 canvas squashed to 104px). Now grid + aspect-ratio thumbs;
  detail canvas aspect fixed too.
- Garage lag fix: cached 420x220 thumbnails (painted once, lazy on
  scroll via IntersectionObserver), equip refreshes in place instead of
  rebuilding all 130 cards, cached detail view (980x620), no
  backdrop-blur, update+render paused behind any open panel/pass/login.
- High tiers not buyable: GODLY..EXE are RNG-only, ADMIN ONLY is
  owner-unlock only, in garage + detail + dealership (dealership stock
  pool is COMMON..MYTHIC only). Already-owned high tiers stay owned.
- Menu hides while driving (slides away on DRIVE; ☰ MENU button or M
  brings it back; auto-hides after 4.5s when no panel is open).
- Settings panel: HOME (teleport to spawn in own car), EXIT TO TITLE,
  traffic/police/shake toggles, camera view, logout, cloud devices.
- Cloud accounts (server.js changed — push BOTH files): register/login
  from any device, scrypt password hash, random session token per device
  (only token hash stored, 30-day expiry, max 10 devices), save sync
  (pull newer on entry, push changes every 12s + on pagehide, last write
  wins, pre-cloud backup kept), Settings lists logged-in devices +
  "log out other devices", logout ends that device's session. Existing
  local accounts auto-migrate to cloud on first online login; offline
  file / unreachable server falls back to the local device account.
  Storage: JSON file at NITROVERSE_DATA or ./nitroverse-data.json,
  written synchronously (atomic rename). WARNING: Render free filesystem
  is ephemeral — accounts reset on deploy/restart unless a persistent
  disk is attached and NITROVERSE_DATA points to it.
Verified: Node stub harness running the real client scripts against the
real server — 30/30 (pass gate wrong/correct, patrols spawn + HUD, exit/
walk/enter own, steal traffic +wanted, chase, SPACE-tap exit, dealer
stock buyable-only, GODLY not buyable, garage 130 cards + ADMIN ONLY
click does not buy + thumb cache + equip no-rebuild, menu hide/toggle,
settings home/exit/drive, cloud signup + save uploaded + device label).
Server endpoint test 10/10 (register, duplicate, save, wrong pass,
2nd-device login gets save, sanitize, revoke others, revoked rejected,
survives restart via data file, health). Not Chromebook-tested.
Deploy: push index.html AND server.js to GitHub main + Render manual
deploy, verify "STAGE 43 · PASS + EXIT CAR + POLICE".

## Stage 44 — Menu + Traffic + Modes + Secrets + Boats (Dec 18, 2026)
- Menu blocking fix: ☰ MENU pill overlapped the dock (both top-left),
  covering GARAGE/RNG. Dock now starts below the pill (top:62px), scrolls
  on short screens, slides straight left when hidden. 🏠 HOME pill beside
  ☰ MENU while driving (or press H) -> back to spawn in your car.
- Traffic spawn nowhere fix: far respawn put cars on a vertical road
  heading east/west (drove through blocks into nowhere); no lane keeping
  (intersection turns drifted off-road for good); stolen traffic never
  replaced; turning traffic back ON spawned nothing. Now: lane-correct
  spawn spots (road + lane side + matching heading, never ocean, never
  on another car), lane-centre steering (traffic + patrol police),
  off-road/far respawn to a proper lane, top-up to 14 near the player.
- Grip fix: lateral-slide decay was swallowed by a comment
  ("// Drift Master sliderSpeed*=..."), so sideways velocity never decayed
  and the car slipped like ice. Restored, normal grip 8.6 -> 11.5,
  planted turn-in; handbrake/Drift Master/boats still slide on purpose.
- Police Chase / Free Roam toggle in Settings (save.settings.mode,
  default chase, saved + cloud-synced). Free roam: wanted forced 0,
  patrols only, no chase/bust, crashes/stealing earn no stars.
  Admin SET STARS switches back to chase mode.
- Secret hyper spots: 6 hidden parked hyper cars (Downtown south,
  Neon, Sunset, Summit, Void, Marina districts), no minimap marker,
  gold glow pillar within ~1050 units. Exit, walk up, SPACE to drive;
  +$1,000 first find each (save.secretFound); driving does NOT unlock
  the car in the garage. Spots refill while the player is far away.
- Ocean boats: 5 enterable boats at the east harbor shore (speedboat,
  sailboat, yacht, fishing boat, cruiser) + 3 ambient cruisers sailing
  the ocean. Exit at shore, walk to boat, SPACE. Boats fast on water
  (max 348), crawl beached; cars crawl in deep water (x>11500), swim
  slow on foot; wake particles; ocean edge clamp. Boat 3D model
  (lofted hull/deck/cabin/mast+sail/outboard, bobbing) + 2D fallback.
  Parked-car cap never deletes secret/boat cars.
Verified: Node DOM-stub harness running the real client scripts —
19/19 (traffic 14 lane-correct spawns, heading matches lane, 100% on
roads after 10s sim, top-up, grip vy 220 -> 0.7 in 0.5s, free-roam
toggle clears/blocks wanted, chase back, secret enter +$1,000 not
unlocked, boat enter + sail 334 speed on ocean, home pill -> spawn,
dock CSS). All 3 client scripts + server.js syntax OK, no duplicate
IDs, index/offline identical. Not Chromebook-tested.
Deploy: push index.html AND server.js to GitHub main + Render manual
deploy, verify "STAGE 44 · MENU + TRAFFIC + MODES + SECRETS + BOATS".

## Stage 45 — 27 Abilities + EXE Event + Admin OP + Owner Car (Dec 18, 2026)
- 27 abilities total (was 17): 5 new wheel powers — Nitro Sip (COMMON),
  Oil Slick (RARE), EMP Pulse (EPIC), Rocket Ram (LEGENDARY),
  Starfall Barrage (CELESTIAL, new wheel tier).
- 2 EXE abilities are EVENT ONLY: Cursed.exe Rampage + Haunted.exe Scream
  drop at 0.1% only during EXE events (Dec 18-31 + Oct 25-31, Los Angeles
  dates, server-decided online); exactly 0% outside the event. Owned EXE
  abilities are kept forever. Odds panel shows EVENT LIVE / EVENT ONLY.
- 3 ADMIN ONLY OP abilities: Owner Wrath (mega-blast + clear wanted +
  shield/repair +$500), God Mode (15s shield+ghost+invisible+overdrive+
  freeze), Admin Black Hole (pull everything in, blast out, +$1,000).
  Never from the wheel (0%, not in server table), granted on owner redeem,
  stripped for non-owners and on admin relock.
- Wheel odds rarer at the top, true + displayed, sum 100: COMMON 42
  (41.9 during EXE event), RARE 25, EPIC 15.2, LEGENDARY 8, MYTHIC 5,
  GODLY 2.6, CELESTIAL 0.9, VOID 0.8, OMEGA 0.35, SECRET 0.15, EXE 0.1
  event-only. $1,788 holiday price kept; spin completion counts the 24
  wheel/event abilities (admin abilities never block or charge a spin).
- Dealership rare cars EXPENSIVE: buyable prices scale RARE x4, EPIC x6,
  LEGENDARY x9, MYTHIC x14 (garage same prices, no bypass; owned cars
  unaffected). GODLY+ still RNG only, never in dealership.
- Owner-only car: EASON DEMON X appended as car 131 (index 130, ADMIN ONLY
  tier). Owner redeem/admin unlock only; never RNG/dealership; stripped
  for non-owners and on relock; setOwnCar refuses non-owners.
- Server: wheel table/EXE event mirror the client, cloud-save limits
  raised to 27 abilities / 131 cars (was truncating abilities to 17).
Verified: Node DOM-stub harness on the real client scripts 39/39 (27
abilities, table sums 100, EXE event on/off dates, 200k-spin Monte Carlo:
EXE 179, SECRET ~0.15%, CELESTIAL ~0.9%, admin drops 0; every new/EXE/
admin ability fires with measured effect; non-owner admin stripped, EXE
kept; 131 cars, owner car not buyable/dealer-clean, rare x4/mythic x14
prices). Live local server: /health, /api/wheel/odds (exeEvent:true),
spin + replay idempotent, serves Stage 45. All 3 client scripts +
server.js syntax OK, no duplicate IDs, index/offline identical.
Not Chromebook-tested.
Deploy: push index.html AND server.js to GitHub main + Render manual
deploy, verify "STAGE 45 · 27 ABILITIES + EXE EVENT + ADMIN OP".

## Stage 46 — Titles + Score + Leaderboard + Profile (Dec 18, 2026)
- Score counts every second while playing: +1/sec base, +1/sec for every
  wanted star, and smashing/colliding (closing speed 70+) pays an instant
  bonus (10-100 by impact) plus a combo rate (+2/sec per smash, stacking
  to +10/sec for 5s, 0.45s anti-farm cooldown). Speed-based score removed.
  HUD pill shows the live rate (+X/sec · stars · combo).
- 16 titles: Rookie Driver, Road Runner (500), Street Racer (2,500),
  Wanted Legend (10,000), Nitro Legend (30,000), Crash King (25 smashes),
  Demolition Expert (100), Cash Hunter (25 gifts), Gift Grabber (100),
  Collector (10 cars), Garage King (50), Ability Master (10 abilities),
  Secret Finder (1 spot), Shadow Finder (6 spots), EXE Survivor, and
  👑 OWNER — owner-only, never earnable, auto-equipped for the owner,
  stripped on relock/import/non-owner. Unlock toasts; equip in PROFILE.
- Leaderboard in the empty right-side spot under the title badge: global
  top scores from cloud accounts (GET /api/leaderboard) online, live room
  players in multiplayer (score/title/profile ride in mp state), your row
  highlighted and always shown. Offline/solo shows your row.
- 👤 PROFILE menu: decorate avatar (14), avatar frame (7), banner (8) and
  name color (8) with a live preview card; owner gold frame/banner are
  owner-only. Decoration shows on the leaderboard + multiplayer state and
  syncs in the cloud save (server sanitizes profile ids).
- Server: /api/leaderboard endpoint, profile sanitizing in cloud saves,
  multiplayer state carries score/title/avatar/frame/banner/color, car
  clamp raised to 130 (owner car).
Verified: Node DOM-stub harness on the real client scripts 24/24 (16
titles, owner auto-equip + strip for non-owner, rate 1/sec base and
4/sec at 3 stars, smash bonus + combo + cooldown, score ticking at rate,
profile render/equip/locked-title refusal, owner frame, leaderboard self
row, rate pill). Live local server 8/8 (health, serves Stage 46,
register, cloud save, leaderboard row + profile, bad profile sanitized,
multiplayer state accepted). All 4 client scripts + server.js syntax OK,
no duplicate IDs, index/offline identical. Not Chromebook-tested.
Deploy: push index.html AND server.js to GitHub main + Render manual
deploy, verify "STAGE 46 · TITLES + SCORE + LEADERBOARD + PROFILE".

## Stage 47 — Wanted ★7 + Military + Home + Gift Cars + Score Admin (Dec 18, 2026)
- Wanted max ★7, floor ★1 in Police Chase (never clears to 0; free roam
  floor 0). Escaping/bust/admin reset drop to ★1 only; in game only an
  ability (Divine Judgement / Owner Wrath / God Mode / Admin Black Hole /
  Reality Break step-down) resets toward ★1. HUD shows 7 star slots.
- Upgraded units by stars: ★2 interceptors, ★3 SWAT, ★4 armored trucks,
  ★6 military, ★7 military + tank (9 units). Per-unit top speed/turn/mass,
  deployment toasts, HUD strongest-unit label, minimap icons, distinct 3D
  visuals (SWAT/armored/military/tank with tracks + turret).
- 🏠 HOME pill / H key / Settings HOME now return to the homepage/title
  screen (not spawn); car position and wanted stars stay.
- 🎁🏎️ Gift cars: server admin action `giftcar` (owner car rejected),
  slash `/giftcar NAME #12` or `/giftcar NAME Comet Sovereign`, and
  👥 PLAYERS → GIFT THEM THIS CAR. Recipient keeps the car forever;
  duplicate gift converts to cash by tier.
- 📣 Announcements show as a big banner on everyone's screen (server
  broadcast to all rooms + relay-room peers), with delivered count.
- ⌨️ Slash/unlock fixed: `/unlock` and UNLOCK EVERYTHING directly unlock
  all 131 cars + 27 abilities with feedback (cross-script scope bug).
- ⭐ Admin score control: 🎮 MY GAME → SET SCORE EXACTLY / ADD SCORE,
  slash `/score 50000`, `/score +5000`, `/score -500`. Score stat card on
  admin home. Admin hardening: no silent button failures — errors show in
  the yellow result box; stats refresh on panel open.
Verified: DOM-stub harness on real client scripts — wanted floor/max/
ability reset, home homepage, /unlock 131/27, /wanted clamp, score
set/add/slash exact, and every admin button click-tested with no throws
(server actions report offline cleanly). Local server: health, Stage 47,
admin login, giftcar delivered + owner-car rejected, announce delivered
count. Not Chromebook-tested — Eason's play-test is the final check
(★6/★7 military/tank, home, gift car to a friend, announce banner).
Deploy: push index.html AND server.js to GitHub main + Render manual
deploy, verify "STAGE 47 · WANTED ★7 + MILITARY + HOME".

## Stage 48 — Homepage Safe + Commands + Garage Lag (Dec 18, 2026)
- Homepage safe: the world PAUSES behind the title screen (stepGame
  early-returns when not playing) — traffic/police no longer chase, ram,
  bust or escape on the homepage, score/pickups don't tick, peer bump is
  off, and the player is excluded from vehicle collisions. HOME and DRIVE
  both run homepageSafeZone(): nearby police (<460) / traffic (<340) are
  cleared, all momentum is killed, and police spawns get a grace period,
  so DRIVE never starts with an instant hit. Wanted stars + car position
  are kept.
- Commands fixed: /gift, /giftcar, /kick, /ban and /announce now deliver
  through the multiplayer room itself (peer events in state, whitelisted
  + clamped server-side; works on server rooms AND relay rooms), so they
  no longer fail with "Admin disabled / server login needed". Announce
  also tries the server for a global banner (quietly, deduped). Unban
  still needs the server login. Amounts parse commas/$ (/gift Friend
  5,000, /cash 1,000, /score +2,500); /wanted validates; command errors
  surface in the result box instead of failing silently. Note: room
  commands are peer-delivered, so a forged client in the room could send
  them too — server login remains the enforced path for ban/unban/global.
- Garage lag: reopening reuses the built grid (only prices/equipped
  refresh), one innerHTML build + delegated clicks (was 131 nodes with
  per-card handlers every open), thumbnails 420x220 -> 300x157, detail
  canvas 980x620 -> 720x456, and content-visibility:auto so off-screen
  cards skip layout/paint.
Verified: Node DOM-stub harness on the real client scripts 27/27
(homepage frozen/no-hit/score paused, goHome clears nearby + keeps
wanted, DRIVE safe start, /gift /giftcar /announce /kick peer packets,
comma amounts, receive gift/giftcar + dedupe, garage 13 flagship cards,
300px thumbs, reopen no-rebuild). Local server: health, serves Stage 48,
gift/giftcar state events broadcast over SSE, unknown events stripped,
amounts clamped. All 4 client scripts + server.js syntax OK, no
duplicate IDs, index/offline identical. Not Chromebook-tested.
Deploy: push index.html AND server.js to GitHub main + Render manual
deploy, verify "STAGE 48 · HOMEPAGE SAFE + COMMANDS + GARAGE LAG".

## Stage 49 (Dec 18) — Cloud Save + Phone Login Fix

Root causes of "cloud doesn't save / can't login on phone":
1. Render FREE filesystem is ephemeral and free services cannot attach
   persistent disks — every deploy/restart wiped `nitroverse-data.json`
   (all cloud accounts). Durable fix needs a paid instance (Starter
   ~$7/mo) + 1 GB disk (~$0.25/mo) mounted at `/var/data`; declared in
   `render.yaml` (`NITROVERSE_DATA=/var/data/nitroverse-data.json`).
   Until that is attached, storage reports `ephemeral` in `/health` and
   in Settings, and the client self-heals (below). Do not claim durable
   cloud persistence before the disk is actually attached.
2. Login fetch timed out after 7s, but a sleeping free Render service
   takes 30-60s to wake — phone logins aborted and silently fell back
   to a local account. Auth now waits 65s with a "waking server" note,
   and never silently creates a divergent local account online.
3. `cloudInit` marked local progress as synced without uploading it, so
   unsent progress never reached the server. Fixed; pushes also carry
   `baseUpdatedAt` and the server returns 409 conflict instead of
   letting a stale device overwrite newer progress.
4. Login overwrote local progress with the server copy. Now local +
   cloud saves MERGE (union cars/abilities/quests/achievements, max
   cash/score/stats) and the merge is uploaded.
5. Dead cloud session (server wipe) was silent. Settings → CLOUD
   ACCOUNT now shows the real status and a RESTORE button (password
   once) that re-registers + re-uploads; login on the original device
   restores automatically. Phone "no account" error explains this and
   warns not to sign up fresh. Old cached stage is detected via
   `/health` stage and offers a cache-busting reload.

## Stage 50 (Dec 18) — Owner Streamliner + Real Abilities + Nitro + Bug Hunt

- Owner-only car (index 130, EASON DEMON X, ADMIN ONLY, same save index,
  equal speed) redesigned as an original liquid-silver teardrop
  streamliner matching Eason's reference: huge enclosed turbine wheels
  with glowing electric-blue curved blades, panoramic dark canopy with
  blue interior glow, red scale/spine lights on the rear deck, thin
  pink rear strip, blue/purple underglow. Garage side/front/rear/top,
  2D fallback and gameplay 3D all read as the same car. No logos or
  trademarks. Owner-only rules unchanged (never RNG/dealership/buyable,
  redeem/admin-unlock only, stripped/refused non-owners + relock,
  giftcar rejected).
- Admin Black Hole fixed for real: root cause was pull + blast firing
  in the same instant and cancelling, plus the 620 speed cap and AI
  braking. Now a sustained 2.2s pull spirals every nearby car (traffic,
  police, military/tank, parked) and gift into a ring around the
  player, then a blast launches them very far (measured >2,300 u/s,
  >3,800 units travelled) with spin. Pulled/launched cars fly over
  buildings instead of sticking. Owner Wrath launches police too
  (previously deleted before the blast). God Mode holds all timers
  15s + ram aura that launches cars you touch.
- Nitro fixed: SHIFT (or new 🔥 touch button — phone had none) now
  raises top speed 368 -> 476 and acceleration hard while held/tank
  lasts, thrust even without W, then back to equal-speed baseline.
  Measured: baseline 368, nitro 476, after 368; 1s accel 211 -> 428.
- All 27 abilities audited with measured state changes (harness):
  Turbo/Rocket/Nitro Sip impulses were clamped by the top-speed cap
  (boost window added); Lightning/EMP/Oil/Haunted victims now stay
  stunned/spun (AI hands off); Gravity Pull drags cars in; Shockwave/
  Ground Pound/Void blasts strengthened; Starfall ring gaps closed
  (centre + 6); Rocket Ram phases through its victim. Cooldowns, true
  odds, owner/EXE restrictions unchanged.
- Bug hunt (94-check DOM-stub harness on the real client scripts):
  driving/turn/grip/drift, collisions, traffic lane spawn, wanted
  floor ★1 / clamp ★7 / free roam, homepage pause, garage build,
  dealership buyable-only, RNG + wheel odds sum 100 (Admin 0%),
  slash /cash /score /wanted /unlock exact + non-owner blocked,
  announce banner, camera views, multiplayer peer state, titles
  owner-lock, secret spots, boats, exit/enter car, score rate,
  cloud merge union+max, home pause. All pass. Not Chromebook/phone
  tested — Eason's play-test is final, especially streamliner look
  in garage vs gameplay, Black Hole pull/blast, and SHIFT nitro feel.
- Deploy: push index.html + server.js (+ README) to GitHub main +
  Render manual deploy, verify "STAGE 50 · OWNER STREAMLINER + REAL
  ABILITIES + NITRO". Server stage bumped to 50 (health/auth/save).

## Stage 51 (Dec 18) — Road Fix + Destructibles + Codes + Battle Pass + Every Button Fixed
- Road root cause: road grid rendered/counted as road east over the harbor
  ocean; deep-water crawl made fake ocean roads run ~29 MPH and blocks
  rendered turquoise with no buildings. Roads now end at the coast
  (COAST_X); every real road (downtown/harbor/marina/coast) is full speed,
  deep-water crawl only in actual deep ocean, boats unchanged.
- Owner abilities pinned gold at top of Backpack (Owner Wrath / God Mode /
  Admin Black Hole), one-tap equip; non-owners never see them.
- Anti-pin: crawl-speed steering, rock-free shove, police back off close;
  traffic slower turns + drives back to lanes from parks.
- Destructible city: traffic lights/streetlights bend→break+fall+sparks,
  trees vaporize into colorful pixels, signs/trash/benches/hydrants/hedges
  react; speed/mass thresholds (light touch only bumps), sounds, debris
  never blocks, respawn 45–120s, lightweight MP prop events, particle caps.
  Buildings stay solid.
- Admin Panel 🎟️ CODES: owner-authorized code generator (cash or any
  non-Admin-Only car incl. EXE), custom/random codes, max redemptions,
  expiry/permanent, list/edit/disable/delete/copy, counts. Server codes
  hashed at rest, atomic one-per-player claims, rate-limited guessing;
  offline LOCAL codes labeled device-only. Render free storage is
  ephemeral — server codes can vanish on deploy/restart like cloud
  accounts; recreate or add persistent disk. Admin Only/owner car codes
  are rejected on create and redeem, client and server.
- Score = personal best only: run starts on DRIVE, ends on HOME/bust;
  bestScore merges by max (local+cloud), leaderboard ranks best, room
  shows run too. Existing score migrated as best. Admin set/add = run.
- Owner car top speed 107 MPH measured (nitro above); all other cars keep
  equal ~81 MPH baseline.
- Battle Pass redesign: full-screen purple, season card, REWARDS/QUESTS
  tabs, XP bar + level badge, horizontal track, premium locked-preview row
  above level nodes, free claimable row below, auto-scroll to current
  level. Same 50 levels/XP/rewards/claimed state; no real-money paywall.
  Quests tab claims the same exactly-$50 quests.
- Achievements expanded to 47 (distance/speed/nitro/smashes/props/stars/
  escapes/gifts/car tiers/abilities/secrets/boats/quests/pass/RNG/wheel/
  multiplayer/best/cash) + 34 new earnable titles in Profile; OWNER title
  stays owner-only; claim-once, cloud merge union/max.
- EVERY BUTTON FIXED root cause: Escape/HOME set inline display:none on
  all panels; class-opened panels (garage/RNG/MP/dealer/quests/settings/
  updates/profile) could never reopen. Unified open/close clears inline
  state; title text no longer intercepts clicks; dock z-index below
  panels, never auto-hides on homepage; camera button works even if
  WebGL falls back. Harness click-tested all dock buttons + DRIVE/MENU/
  HOME/camera/ability/nitro touch, open→close→reopen.
- Verified: DOM-stub harness on real client scripts 103 pass (roads
  downtown 82/harbor 82/deep 28 MPH, owner 106.9, nitro 130.7, traffic
  14/14 on road, pin recovery, prop light-vs-hard, BP/quest/achievement
  claim-once, best-score 5000→5000→8000, local codes) + real server
  integration 26 pass (auth/create/redeem/duplicate/maxed/expired/
  disabled/Admin-Only rejection/rate-limit/hashed-at-rest; test copy with
  swapped owner hash — shipped hash untouched). Syntax, duplicate IDs,
  index/offline identical. Headless only — Eason's Chromebook/phone
  play-test is final.
- Deploy: push index.html + server.js + README.md to GitHub main, Render
  manual deploy (no plan/disk change), verify Stage 51 banner. Free cloud
  wipes on deploy: login on Chromebook first to restore, then phone.

## Stage 52
- GLOBAL signed redeem codes (any device, offline, after server wipe; server tracks counts/revocation online; legacy server/local codes still redeem).
- Owner Everything ability (28 total), pinned ADMIN ONLY backpack section.
- DEV MOD / ANNOUNCER roles by account username, server-enforced; `/role USER devmod|announcer|none`.
- Nitro cooldown 5.0s normal + per-car Garage upgrades (rarity caps to 110, 0.50s best); owner/DEV MOD none by default, owner-configurable role rules.
- Tier badges on garage/dealership/detail/RNG; 13-car model batch (one per tier, owner streamliner = ADMIN) awaiting approval before full collection.
- Particle cap/pool/FPS auto-scale; owner car 109 MPH base; admin history + destructive confirmations.
- Size: Stage51 offline 486,386 B -> Stage52 532,945 B (features added); gzip ~173 KB. Runtime: particle cap 150/120 Chromebook, cache caps, LOD lofts, lazy garage thumbs, static city cache.

## Stage 53 (Dec 18) — Owner Car Redesign + Servers Tab + Host Code Hide
- 👑 Owner-only EASON DEMON X redesigned again (Eason: "mine car it too
  ugly"): longer/lower liquid-silver teardrop (162x66, lower deck +
  canopy), huge enclosed turbine wheels tucked inside the bodywork with
  9 glowing electric-blue swept blades + inner glow ring, bigger
  panoramic canopy, mirrors with glowing glass, door seams + flush
  glowing handles, front splitter + glow edge, side skirts, tapered
  deck lip, 5 rows of red scale lights, pink rear strip. Same geometry
  family in garage side/front/rear, gameplay 3D and 2D top view.
  Owner-only rules unchanged, base top speed 109 MPH before nitro,
  physics box unchanged, detail ~30k verts / LOD ~26k.
- 🌐 Admin Panel SERVERS tab (owner + DEV MOD only, never normal/
  ANNOUNCER): live list of every active own-server room — code, player
  count, player names/roles, host, created/last-active — auto-refresh
  5s, with JOIN, announce-to-that-room and per-player kick.
  `POST /api/servers/list` re-checks owner token / DEV MOD cloud role
  server-side (announcer/normal/forged = 403); no public server list.
  Public MQTT relay rooms are not trackable and are labeled as such.
- 🙈 Host room-code privacy: when you CREATE a room the code shows for
  10 seconds, then auto-hides as •••• in the HUD + code box; tap 👁
  SHOW to reveal for 5 seconds, then it re-hides. Invite copy still
  copies the real link without displaying the code. Joining players
  see the code normally, unchanged.

## Stage 54 (Dec 18) — Owner Car v3
- 👑 Owner car redesigned v3 after Stage53 preview rejection: sleek
  liquid-silver streamliner, concept-hypercar proportions, inset/flush
  turbine wheels with 7 slender electric-blue blades on near-black
  discs (no pinwheel), bodywork arches over wheel tops, teardrop
  canopy on top with silver doors/fenders visible, red scale lights
  only on the rear deck in neat rows, thin pink rear strip, subtle
  underglow. Same design in garage, gameplay 3D and 2D top view.
  Owner-only, 109 MPH base, physics unchanged.

## Stage 55 (Dec 18) — Futuristic Owner Car v4 + Starter Fix
- 👑 Owner car v4 MORE FUTURISTIC: sharp angular silver/black concept
  hypercar — full-width cyan LED blade + splitter, sculpted side
  intakes, floating aero panels, active rear wing + centre fin,
  glowing cyan/purple light lines, bright turbine wheels with glowing
  rings and 9 electric-blue blades, smaller panoramic canopy with blue
  interior glow, red chevron spine scales on the rear deck, pink rear
  LED strip, camera mirrors, haunches. Same design in garage
  side/front/rear, gameplay 3D and 2D top view. Owner-only, 109 MPH
  base, physics unchanged.
- 🚗 STARTER FIX (auto-Godly bug): the roster's index 0 is Celestial
  Phantom (GODLY) and every fresh save defaulted to owned [0] / car 0,
  so everyone joining automatically got a Godly car. New players now
  start with City Hatch (index 24, COMMON) + Shockwave (COMMON) only.
  Godly+ cars/abilities come only from RNG, codes or owner unlock.
  Only the clear fresh-account marker (owned exactly [0], no progress)
  is reset; existing saves with real progress keep everything earned.
- 🛡️ /admin login fixed: enter the owner code (verified server-side
  against the owner hash, rate-limited, HttpOnly session). No
  ADMIN_TOKEN environment variable required; if one is set it also works.
- 🌐 Default SOLO: login/refresh/rejoin starts singleplayer. Joining a
  room no longer writes ?room= into the URL (that caused auto-rejoin on
  refresh); invite links are consumed once, stripped from the URL, and
  join after login + game pass. Leaving a room returns to solo.

## Stage 56 (Dec 18) — Owner Car v5 Even More Futuristic
- 👑 Owner car v5 pushed further futuristic after Eason approved v4
  ("Way better") and asked for more: floating aero blades hovering
  detached off both flanks with glowing cyan/purple edges, front
  canard blades, glowing energy lines flowing nose→tail over the
  shoulders, hover-glow pads under the bright turbine wheels,
  bigger active rear wing + taller centre fin, cockpit HUD glow
  (reticle + data bars) inside the canopy, underglow trail behind
  the car. Still a recognizable sleek concept hypercar, original
  model, same design in garage side/front/rear, gameplay 3D and
  2D top view. Owner-only, 109 MPH base, physics box, particle
  caps and all Stage 55 starter/solo/admin-login fixes preserved.
- 🎲 RNG machine futuristic redesign: dark-glass machine, neon
  cyan/purple glowing energy core with spinning holo rings,
  holographic tier/cash windows, animated energy light bar,
  premium gradient ROLL $500 button, neon name bar + odds panel.
  True odds, server roll, $500 price, Admin Only 0% and reward
  saving unchanged; reveal particles remain capped.
- 🎯 Quest refresh every 1h 30m: rotating set of 6 quests (seeded
  by cycle from a 12-quest pool), progress measured from a stat
  baseline snapshot so progress + claimed reset each cycle, reward
  still exactly $50 claim-once per cycle. Countdown shown in
  🎯 QUESTS and Battle Pass QUESTS tab. Cycle start persisted in
  save/cloud, merge by latest cycle (same cycle unions claimed),
  cumulative questTotal preserved for Battle Pass XP/achievements.
  Online the cycle uses server time from /health (clock-exploit
  resistant); offline uses the local timer and says so.

## Stage 57 (Dec 18) — Solo Default Real Fix + Owner Car v6
- 🏠 SOLO DEFAULT REAL FIX: Stage 55 still auto-joined a room on
  join (HUD "Room K36TZW · 1 player"). Root cause: the invite room
  was stashed in sessionStorage and auto-joined after the login/pass
  gates, and sessionStorage survives refresh + tab restore — so a
  stale stash, or an entry link still carrying ?room=CODE, put the
  player in a room every join. Now boot is always SOLO: stale invite
  stash + room keys cleared, MP.room forced null, no room HUD,
  leaderboard solo. An invite link (?room=) is stripped from the URL
  and only shows a Join / Stay Solo prompt after login/pass —
  default Solo, shown once. Multiplayer only on explicit CREATE
  ROOM, JOIN code, invite-prompt JOIN tap, or Admin SERVERS join.
  Leaving a room returns to solo. NV_STAGE corrected to 57.
- 👑 Owner car v6: a bit more futuristic + higher detail/cooler in
  the same v5 direction — second floating blade layer, glowing
  crown core, roof energy spine, nose fins, energy arcs, extra
  light rows. Garage side/front/rear, gameplay 3D and 2D top view
  match. Owner-only, 109 MPH base, physics/particle caps unchanged.

## Stage 58 (Dec 18) — Solid Cars + Real Crashes
- 🚗 Car-through-car fix: physics substeps 120Hz→240Hz (cap 8) so
  even 2600 u/s ability launches move ~11u/substep (less than a car
  width — no tunneling); de-penetration 82%→full separation with
  tiny slop; solver iterates up to 7x until pileup overlap <0.45u;
  police separation steering so units stop stacking into each
  other. Phase Shift / God Mode phasing still works only while
  active. Anti-wedge recovery preserved.
- 💥 Real crashes: severity tiers by closing speed (tap <55,
  medium 55-139, hard 140-279, severe 280+ u/s) drive bounce
  (.04/.16/.30/.42 restitution), knockback/spin (impulse at contact
  point), screen shake, capped sparks/debris/smoke, skid marks,
  severity crash sounds (rate-limited, near-player only), damage +
  temporary dent patches + headlight flicker (Quick Repair clears),
  traffic brake/hazard reaction and police check-up after hard hits.
  Light tap stays gentle; hard crash is dramatic. Particle caps kept.
- ❤️ Hearts + damage stages: 5 hearts HUD (half hearts shown).
  Repeated crashes accumulate damage by severity: 25+ white smoke,
  55+ black smoke + fire, 85+ critical sparks, 100 explosion
  (capped particles/sound/shake) costing exactly 2 hearts; car
  respawns repaired at a safe road spot with 3s invulnerability.
  0 hearts = run ends (best kept, score reset), hearts restored.
  Refill: +½ heart/40s, full at home, ❤️ heart pickups (+1 heart,
  -45 damage). Quick Repair/God Mode/Owner Everything/shield
  prevent or repair damage; admin REPAIR + /heal restore all.
  Damage persists during a run, resets on new run/home.
- 🏎️ Equipped-car spawn fix: roster-expansion scripts validated the
  equipped car before the full 131-car roster loaded, so owner car
  index130 looked invalid and reset to owned[0] (Celestial Phantom
  GODLY) on every join. Expansions no longer validate equipped/owned;
  final validation after full roster keeps the equipped car exactly
  (invalid equip falls back to City Hatch, never Godly). Equip
  timestamp (carAt) makes cloud merge keep the newest equipped car —
  a cloud default never overwrites it. Server sanitize same fallback.
- 🪽 Floating aero blades actually visible: main + upper blades
  enlarged, moved farther off the body (W*.88 / W*1.04), brighter
  cyan/purple tops + under-glow + end fins, animated bob in gameplay
  3D; 2D top view + garage blades enlarged/brightened to match.

## Stage 59 (Dec 18) — Complete Car Bodies
- 🚗 Root cause of the skeleton look: the lofted body profile was a
  narrow dome, so from top-down only a spine/canopy read as body and
  the trunk/rear deck looked missing on every car. Loft profile now
  takes a flat-deck exponent (body .36, SUV .3, F1 .45, glass .55,
  owner body .32) giving broad solid hood/trunk decks.
- 🧱 Solid shell panels on EVERY car (gameplay 3D, traffic + police
  included): hood deck, trunk/rear deck, tail + nose panels, door/
  side panels, front/rear fenders + arch lips over wheels. Roof/
  canopy, bumpers, headlights/taillights, mirrors and tier spoilers
  unchanged. 2D top view + garage side get matching hood/trunk/door
  panels. Physics box, speeds (owner 109 MPH base), particle caps
  and all Stage 58 collision/crash/hearts/equipped-spawn/blade
  systems preserved.
- 👑 Owner car: solid silver hood/nose/trunk/tail/quarter/door/
  fender panels under the futuristic blades, LED lines and red
  chevron spine (scales now sit on the trunk deck); fender arch
  lips render at every detail level.
- 🛡️ /admin full commands: slash command box + /help, player search
  + per-player buttons, rooms/servers list, code-generator summary,
  command history, clear success/error. Commands: announce, gift,
  giftcar, kick/ban/unban, wanted/clear, unlock, score, heal, role,
  tp, servers/players/codes. Owner session required, rate-limited,
  audit-logged; gift/giftcar/unlock/score also land on cloud
  accounts offline. Owner car can never be gifted.
- 📣 Global announcements: server stores announcements (id +
  timestamp, 10-min expiry); every client polls every 4s and shows
  the big banner once, queued — solo, room, relay, homepage and
  driving all receive them, sender included. Forged creation is
  blocked (owner/role paths only).

## Stage 60 (Dec 18) — Big Real Smoke
- 💨 Smoke rebuilt as big soft layered puffs (was tiny dots/squares:
  2D drew fixed 4px circles, 3D drew small boxes). Each puff is 3
  camera-facing discs with radial alpha falloff (shader material
  16+alpha, blended pass, depth-write off), irregular lobes that
  rotate/swirl, turbulence + wind drift, trail behind the car,
  grows 38-46 -> up to ~150 units while rising and fading.
  White steam (stage 1) vs thick black smoke + orange fire-glow
  puffs inside (stage 2/3); explosion = fireball + black column.
  Emission is accumulator-based (3.6/7.5/11 puffs/s by stage,
  scaled by damage + speed, Chromebook-scaled); particle cap/pool
  unchanged (120 CrOS / 150), so FPS budget is the same.
- 🔧 Damage pacing much slower: thresholds white 45 / black 75 /
  critical 92 / explosion 100 (was 25/55/85/100), per-crash damage
  [0,1.2,3.2,6.5]+closing*.006 (was [0,2,6,12]+closing*.012),
  plus a 0.9s per-vehicle damage gate so grinding contact counts
  as one crash. Measured: 3 medium crashes = ~5 damage (no
  smoke), white after ~11 hard or ~6 severe, black after ~18
  hard, explosion ~24 hard crashes (rare). Hearts/explosion
  (-2) unchanged once critical.

## Stage 61 (Dec 18) — Owner Car Side Cleanup
- 👑 Floating blades KEPT, prettier: dark carbon/silver blades with a
  silver top facet and a thin cyan outer edge only (no big blue/
  purple planks, no heavy glow) — main + upper layers, canards and
  end fins, still detached + bobbing in gameplay 3D, garage
  side/front/rear and 2D top view.
- 🔴 Red spine KEPT, smaller/subtle: tiny muted-red chevrons on the
  trunk centre only (3 rows x 3 in 3D, matching garage/top), not on
  the sides. Crown/roof spine now silver + thin cyan; side light
  lines, turbine wheels and underglow toned to steel/silver/cyan.
- Complete silver/black body, owner-only rules, 109 MPH base,
  physics, Stage 60 smoke and all systems/saves preserved.

## Stage 62 (Dec 18) — Full Admin Panel on /admin
- 🛡️ /admin after owner-code login is the COMPLETE dashboard with tabs:
  HOME (stats + cloud accounts + announce-all), MY MONEY (add/remove/set
  cash by username), UNLOCK (cars/abilities/everything by username),
  PLAYERS (search + gift/kick/ban/clear/heal/unlock/tp live, plus
  gift/score/role by username offline), SERVERS (rooms, join code,
  announce-to-room, kick), CODES (full generator), MY GAME (score,
  heal, wanted, traffic/police/shake/mode settings, nitro role rules),
  COMMANDS (slash box + history), AUDIT.
- 💵 Money/unlock/score/settings write the cloud account save and appear
  in game on next login/sync (UI says so); online room players also get
  live admin events (new cashset/unlockall/settings client handlers).
  Owner car + owner abilities only ever go to the owner account.
- 🎟️ Codes on the page: GLOBAL signed codes signed server-side only when
  the owner re-enters the owner code for that create (verified vs hash,
  key derived in memory, never stored — same Stage52 payload/signature,
  verified before reply, registered for counts/revocation) and SERVER
  codes (hashed, text shown once). Custom/random names, cash/car,
  max redemptions, expiry days/permanent, list with used/max/status,
  edit max/expiry, disable/enable, delete (global = revoke), copy.
  Admin Only / owner cars can never be coded.
- 🔒 Owner session only (401 unauthenticated on every panel action),
  rate-limited, every action audit-logged, confirmations on destructive
  buttons (ban/kick, money set/remove, unlock, code disable/delete).
- Stage 61 owner car + all systems/saves preserved. Cloud still wipes
  on Render free redeploy (Chromebook login first after deploy).

## Stage 63 (Dec 18) — Owner Everything 10s Cooldown
- 👑 Owner Everything cooldown 30s -> 10s: `P.abilityCd=10` in
  useAbility() and backpack ABIL_META cooldown 10 (description now
  says 10s cooldown). Ability button/backpack countdowns read the
  same timer, so they show 10s -> ready. Owner-only check, effects
  (12s god mode + pull/blast etc.), and every other ability
  cooldown unchanged. Stage 62 full /admin panel + all systems/
  saves preserved.

## Nitroverse Demo — Stage 63 (full)
Naming: game shown as "Nitroverse Demo — Stage 63" (title, loading,
homepage, update log, /admin, README). Future stages: Demo + number.
- 👑 Owner grant fix: owner ALWAYS owns all 4 owner abilities
  (Owner Everything/Wrath/God Mode/Admin Black Hole) = 28/28 via
  redeem/login/device/cloud merge/import (migrateSave +
  sanitizeAbilities + mergeSave + server sanitize). Non-owners stripped.
- 🛡️ /admin LOGIN fixed: form submit + Enter, immediate
  "⏳ CHECKING…" loading, 65s wake timeout, visible wrong-code /
  lockout / unreachable errors, same-origin cookie session.
- 🏎️ ALL cars detailed: Stage52 batch geometry now every car
  (detail LOD), rarity-scaled (Common/Rare clean lip, Epic+ scoop/
  spoiler, Godly+ intake, Omega+ light line, Secret+ light segments),
  unique silhouette variant + deterministic unique colours per car,
  garage opens on ALL + 🎄 LIMITED filter. Traffic keeps cheap LOD.
- 🚔 On-foot police combat: wanted + exit car -> police stop,
  officers deploy/chase/shoot (tracer/muzzle/sound, -1/2 heart,
  0.85s invuln, cover/range/accuracy by stars, military stronger).
  Ram officer/his car to kill -> weapon drop -> walk-over pickup ->
  shoot (click/X/J/touch), ammo/reload R, kills +wanted, 0 hearts =
  run over/respawn. Free roam: no deploy/shoot. Caps 9/32/12.
  MP basic shoot tracer sync (server whitelist + clamp).
- 👁️ First person on foot: pointer-lock mouse look / drag look,
  WASD+strafe, hands+weapon overlay (sleeve = character colour),
  centre crosshair with gun, hitmarker, V toggles third person.
  Entering car exits pointer lock; driving camera preference never
  touched on foot, so original view restores exactly.
- 🎲 RNG CAR/CASH/CHARACTER: true odds CASH 40 / CHARACTER 15 /
  car tiers 45 (sum 100, $500, server roll). Character tiers
  COMMON/RARE/EPIC/LEGENDARY/MYTHIC/LIMITED/ADMIN ONLY; inside
  CHARACTER: 48/28/15/6.5/2.5, LIMITED Santa 0% (event only),
  ADMIN ONLY owner character 0%. Duplicates -> cash. 15 characters,
  equip in Profile, shows on foot/multiplayer/FP sleeve.
- 🎄 Christmas event Dec 18-31 (Los Angeles): snow, plaza tree,
  lights, Christmas gifts on roads (drive/walk, respawn, HUD +
  event page countdown). Reward track claim-once: 10 gifts $2,500,
  25 EMP Pulse ability, 40 SANTA HELPER title, 60 LIMITED Santa's
  Sleigh car (appended index 131, detailed sleigh model, equal
  speed, LIMITED garage filter/badge, never RNG/dealership/code),
  80 $10,000, 100 LIMITED Santa Claus character. Kept forever once
  claimed; unclaimed LIMITED gone after Dec 31. Progress
  saves/cloud-merges (max gifts, union claimed).
- Roster now 132 cars (indices preserved, sleigh appended).
  Bug fixes: garage default flagship-only, camera F/V/R keys
  fighting on-foot controls, bust while on foot, hearts regen on
  foot, escape distance counts officers.
- Verified: syntax all scripts + server, IDs unique, node harness
  22 checks (cooldown, odds, owner grant, combat deploy/shoot/ram/
  drop/pickup/kill/reload/free-roam, xmas claims once), server
  integration (health 63, /admin wrong-code + login + cookie,
  RNG odds + 40 rolls no LIMITED/ADMIN). Headless only — Chromebook
  play-test is final. Cloud wipes on free redeploy: Chromebook
  login first, then phone.

## Nitroverse Demo — Stage 64 (Dec 18) — /admin Login Really Fixed
Root cause: Stage 63 changed the login box to
`<form id="login" onsubmit="login();return false">`. In an inline
handler, `login` resolves to the form element itself (document
named access), not the `login()` function — clicking LOGIN threw,
`return false` never ran, and the browser did a default GET submit
to `/admin?`, reloading the page and clearing the field with no
error (exactly the video). Stage 59/62 used a `<div id="login">`
+ button onclick, which worked.
- Fix: form `id="nvLoginForm"`, handler `nvAdminLogin()` bound via
  addEventListener('submit') + preventDefault. Enter submits once
  (old keydown double-handler removed).
- Wrong code: clear error, code STAYS in the box (selected for
  fixing), server returns attemptsLeft (5 tries -> 10-min lock).
- Lockout: server 429 + retryAfter (+ Retry-After header); page
  shows a live m:ss countdown and re-enables LOGIN at zero.
- Autofill off: autocomplete="new-password" + name="nv-owner-code"
  + autocapitalize/autocorrect/spellcheck off (no more Eason5643
  username suggestion over the box). Hint: owner code, not game
  username/password.
- Success verifies /api/admin/me (cookie actually stored) before
  loading the panel; blocked cookie shows a clear message.
  Session cookie unchanged (HttpOnly SameSite=Strict 8h), so
  refresh stays logged in. Code normalization unchanged
  (non-alphanumeric stripped, uppercased, hash compared).
- Naming: "Nitroverse Demo — Stage 64" everywhere; health 64.
  All Stage 63 systems/saves preserved.

- 🎄 Christmas tree rebuilt: was 330x474 stacked green blocks at
  spawn (0,0) blocking the homepage. Now ~210 wide x ~310 tall at
  plaza offset (-320,-320): 5 tapered octagon layers with snow
  rims, trunk, red skirt, spiral twinkling light string, 30
  ornaments, gold crossed-bar star, 6 gifts around the base.
- 🏷️ Title centered: final CSS override centers #title, h1
  clamp(34px,7.2vw,84px) max-width 96vw (small screens
  clamp(28px,9vw,52px)); the old 220px left padding + 12vw size
  cropped "Nitroverse" off the left on Chromebook.

- 🔥 Garage nitro upgrades: unowned car shows disabled
  "🔒 Own this car first"; buyUp() refuses unowned; server
  sanitizeSave + client mergeSave drop nitroUp entries for cars
  not in owned. Owned-car upgrades unchanged.

- 🏎️ Vehicle speed by rarity (base MPH before nitro):
  COMMON 85, RARE 87, EPIC 90, LEGENDARY 93, MYTHIC 96, GODLY 100,
  CELESTIAL 104, VOID 108, OMEGA 112, SECRET 116, GLITCH 120,
  EXE 125, LIMITED 118. ADMIN ONLY speed owner-controlled
  (Admin -> MY GAME, save.adminSpeed 60-200, default 109). Physics cap =
  MPH/0.22 u/s; accel 292+(MPH-85)*3, braking 470+(MPH-85)*2, grip/yaw scale slightly.
  Nitro +108 u/s (+24 MPH) on top. Garage stats show real MPH.
  Police tops raised slightly (sedan 262 ... interceptor 352 u/s
  = 58-77 MPH) — still below Common 386 u/s, escapable.

- 🎄 LIMITED fully integrated: speed 118 (between Secret 116 and
  Glitch 120), unique #ff2e63 badge (not Mythic pink), garage
  LIMITED filter + stats, RNG odds display LIMITED 0% row (client
  + server table), dealership showcase card (display only,
  event-only, equip if owned), code/gift car lists exclude
  LIMITED (server already rejects gift/code #131), admin unlock
  owner=132 incl. sleigh / friend=130, sparkle trail while
  driving the sleigh, unique sleigh model/lights/lantern.

## Nitroverse Demo — Stage 65 (Dec 18) — Golden Santa Sleigh + Quality Pass

- 🎅 LIMITED Santa's Sleigh redesigned to match the reference:
  golden/red illuminated OPEN sleigh — curled gold runners (front
  + rear spirals, scroll struts), high back seat with red cushion,
  gold side panels with big scroll curl + red inset, light dots
  along the trim, rounded gold front dashboard, gift sack +
  presents, front lanterns. NO wheels, spoiler or car roof in
  garage side/front/rear/top, gameplay 3D, or 2D top view.
  Root cause of the red-car look: garage detail + 2D top used the
  generic car renderer; both now route body 'sleigh' to dedicated
  drawSleighDetail/drawSleighTop, and sleigh3D was rebuilt.
  LIMITED 118 MPH, Christmas-event-only rules unchanged.
- 🧹 Quality audit (324 client functions scanned): 1 dead function
  removed (cacheCode writer; legacy loadCache reader kept, still
  used), no duplicate function definitions in scope (api x3 are
  separate scoped helpers), no TODO/FIXME. Garage thumb/detail
  caches bounded (160/32, were unbounded Maps), detail cache key
  includes body, paintTexture flakes 260->140 (faster first
  paint), 2D render trees array reused (no per-frame alloc).
  Particles were already pooled/capped and the static city
  already cached — left alone. Honest size: sleigh art adds
  ~+297 lines / +16.7 KB to index.html; the audit removals are
  small. Net growth is the sleigh, not bloat.
- Naming: "Nitroverse Demo — Stage 65" everywhere; health 65.

## Nitroverse Demo — Stage 67 (Dec 18) — cloud restore/lookup fix
- Root cause: remembered session skipped to game-pass gate after a deploy
  wiped cloud account+token; nothing re-registered without the password,
  so /admin said “No cloud account”. Now reachable-server + dead/missing
  cloud session forces one username+password login (once per tab), auth
  re-registers/restores + uploads merged save immediately; upload failure
  is shown and retried (syncedAt stays 0). Register can carry the device
  save atomically. Homepage cloud pill (signed in as … / not connected,
  tap = Settings restore); Settings RESTORE retries 3x; cloudInit retries.
- Auto-login audit: remembered session same device/tab only; logout clears
  session + cloud token (+ server logout) and needs password again; other
  device has no session and must login; game pass asked every fresh entry.
- /admin: HOME cloud accounts are tap-to-fill buttons; lookup/money/unlock/
  commands accept case-insensitive unique partial names; not-found errors
  list existing accounts (or explain 0 accounts + login-not-pass).
- Naming: "Nitroverse Demo — Stage 67" everywhere; health 67.

## Nitroverse Demo — Stage 66 (Dec 18) — EMERGENCY /admin login fix

- Root cause: `\'` inside the ADMIN_PAGE template literal was served as a bare `'`, breaking JS string literals in renderPlayers/renderServers/renderCodes — the entire admin script had a syntax error, so LOGIN did nothing and showed no error (Stage 62-65).
- Fix: correct `\\'` escaping; login moved to its own small script right after the login box (plain button onclick + Enter keydown, no form submit), always-visible status, fetch timeout, HTTP status/error shown, lockout countdown, success verifies cookie then loads panel (reload fallback).
- Naming: "Nitroverse Demo — Stage 66" everywhere; health 66. Sleigh/quality/all systems preserved.

## Nitroverse Demo — Stage 68 (Dec 18) — performance / glitch fix

- Chromebook lag/glitch pass, no features removed, saves unchanged:
  dynamic resolution starts 0.85x on ChromeOS (floor 0.62, cap 1.0) with
  quantized canvas resize (no realloc glitch); particle/snow budgets scale
  harder with frame time; HUD speed/ability DOM writes moved from every
  physics substep to an ~8Hz change-only tick; leaderboard 2.5s + skip
  unchanged DOM rebuild; minimap ~20Hz with cached context; announce poll
  8s, cloud sync 20s, both skip hidden tabs; far vehicles culled >2350,
  detail LOD <600; blue/black self-check samples 96x96 instead of a
  full-frame readPixels stall; static city rebuild threshold 520->600;
  physics substeps 240Hz only above launch speed, 140Hz otherwise;
  persist() stringifies the save once; main loop skips hidden tabs and
  caches the panel-open DOM query.
- Naming: "Nitroverse Demo — Stage 68" everywhere; health 68.
- Owner unlock-all fix: owner account (case-insensitive Eason5643 / owner flag) gets all 132 cars including LIMITED sleigh (131) + owner car (130) via /admin unlock, in-game UNLOCK EVERYTHING, live event, cloud merge and server sanitize; non-owner unlock-all stays 130 (excludes 130/131).

## Nitroverse Demo — Stage 69 (Dec 18) — login / pass refresh fix

- Root cause: every login success called `location.reload()`, then cloud
  sync ran during game-pass entry — a cloud merge differing from local
  (or a dead token after a deploy wipe) reloaded/swapped screens while
  typing the pass, so login + pass kept refreshing/glitching.
- Fix: one stable flow in a single page load — login once -> game pass
  -> homepage. No reloads in login/pass/cloud flow (explicit logout,
  save import, cache-bust tap and WebGL-context restore only). Cloud
  work starts only after the pass is accepted; merged saves apply in
  place; restore prompt appears at most once and only after the pass;
  remembered session goes straight to the pass; double-click/Enter
  during login is guarded; errors stay inline.
- Naming: "Nitroverse Demo — Stage 69" everywhere; health 69.

## Nitroverse Demo — Stage 70 (Dec 18) — owner recognition fix

- Root cause: owner-code redeem marked the device + granted all cars on
  the then-current save, but login/cloud `applySaveInPlace` replaced the
  whole save with the account copy (owner:false, few cars) and wiped it —
  garage showed RNG ONLY / OWNER ONLY locks for the owner. Owner grant
  also only auto-added cars 130/131, never the full garage.
- Fix: device owner proof re-applies on every save swap + cloud merge;
  `migrateSave` (client) and `sanitizeSave` (server) grant an owner ALL
  132 cars + 4 owner abilities (28/28) + owner character on every path
  (redeem/login/cloud/import/admin unlock). Admin unlock events mark the
  device owner + refresh badge/garage. Slash `/unlock` owner = 132.
- Non-owners unchanged: locked normal, unlock-all = 130 (no owner car /
  LIMITED sleigh), username alone never grants owner (only owner code
  redeem on the device, owner flag in save, or owner-authenticated
  admin grant).
- Naming: "Nitroverse Demo — Stage 70" everywhere; health 70.
- Stability: global error boundary (toast, throttled, no freeze), main
  loop survives frame errors and always re-queues rAF, garage/detail/
  dealer/quest null guards, cloud sync/init overlap guards, hidden-tab
  timer skips.

## Nitroverse Demo — Stage 71 (Dec 18) — Upgrade All Vehicles

- Admin Panel (in-game 🎮 MY GAME + /admin MY GAME): 🔥 UPGRADE ALL
  VEHICLES upgrades nitro cooldown to rarity max for every OWNED
  vehicle at once. Shows owned count, vehicles not maxed, levels
  gained and total Custom Cash cost; confirm dialog shows cash
  before → after; deducted once; insufficient cash = clear message,
  nothing charged, no partial upgrade. Unowned vehicles excluded.
- /admin version targets a cloud account by username (lookup shows
  the plan first), writes the cloud save, and sends a live
  `nitroupgradeall` event if the player is online in a room.
  Server recomputes the plan with the same caps/cost curve as the
  client (LIMITED max 20, the client default).
- Owner/DEV MOD rules preserved in game; /admin stays owner-session
  only. Persistence: save.nitroUp + cash persist/cloud-merge as
  before (merge keeps max level per car).
- Naming: "Nitroverse Demo — Stage 71" everywhere; health 71.
- EASON DEMON X badge reads OWNER ONLY everywhere (garage/detail/
  RNG/dealer via tierBadge, /admin car list #130; internal tier stays
  ADMIN ONLY so locks/RNG 0%/gift-code exclusions are unchanged).
  Stats best in game: default 130 MPH, ACC 120, GRP 110 (EXE is
  125/112/100). Owner custom Admin speed setting still controls top
  speed, new default 130; pre-Stage71 saves with the old 109 default
  migrate to 130 once. Displayed speed = tierMph() actual base top
  speed; changing the setting updates displayed stats live.

## Nitroverse Demo — Stage 72 (Dec 18) — Nitro Upgrades ~80% Cheaper

- Per-car nitro cooldown upgrade cost curve cut ~80% at every level/
  rarity: `250*(lvl+1)^1.35` rounded to $50 ->
  `50*(lvl+1)^1.35` rounded to $10 (client `costFor` and server
  `nitroCostFor` identical, so garage, in-game Admin UPGRADE ALL
  VEHICLES and /admin upgrade-all totals all match what is charged).
- Examples: level 0->1 $250 -> $50; level 9->10 $5,600 -> $1,120;
  level 19->20 $14,250 -> $2,850.
- Existing nitro levels untouched; caps/cooldowns/owned-only rules
  unchanged. Naming: "Nitroverse Demo — Stage 72" everywhere;
  health 72.


## Nitroverse Demo — Stage 73 (Dec 18) — Admin Money Fix + Big Numbers
- Root cause: cash capped at 999,999,999 in server sanitizeSave, /admin
  money action, gift command and client cashset/live-event clamps. Once
  balance passed ~$1B (Eason: $103B), admin ADD added nothing and /admin
  could clamp back to $999,999,999. Score capped 1e12.
- Fix: CASH_MAX = SCORE_MAX = 1e18 ($1Qi) client + server; addCash,
  migrateSave, sanitizeSave, money add/remove/set, gift, cashset and
  live events all clamp to the new max only. Add/set/remove exact,
  HUD immediate, persists/cloud-merges (merge already max).
- fmtBig everywhere money/score shown (HUD, leaderboard, garage,
  dealership, RNG/wheel, admin in-game + /admin, profile, toasts):
  below 100M full commas; >=100M shortened M/B/T/Qa/Qi/Sx/Sp/Oc/No/Dc
  (100M, 103B, 1.23T). Admin amount boxes accept typed suffixes
  (100M, 1.5B) via parseBig client + server; new $100M/$1B/$1T/$1Qa chips.
- Naming: "Nitroverse Demo — Stage 73" everywhere; update log entry.

## Nitroverse Demo — Stage 74 (Dec 18) — Player IDs + Money Save Fix + Characters
- Every account gets a permanent player ID `NV-XXXXXX`, shown in Profile,
  leaderboard, cloud pill, in-game admin players list and /admin. Admin
  panel + /admin + slash commands target by ID for money/unlock/gift/
  score/role/kick/ban (username search secondary; ambiguous duplicate
  username asks for the ID). Duplicate usernames are separate accounts:
  same name + different password = new ID; login picks by password.
  ID is stored in save + account record; a cloud-wipe restore re-adopts
  the same ID from the device. Roles/bans keyed by ID.
- Money save fix: root cause was merge taking max cash, silently
  undoing admin TAKE AWAY/EXACTLY/set-lower on login/sync, plus local
  persist keyed by username. Now cashAt/scoreAt stamps: newest balance
  wins every merge; admin add/remove/set persist locally by ID and push
  cloud immediately; live cashset carries cashAt.
- 🧑 CHARACTERS main-menu button + Profile tab open the character grid
  grouped Common→Rare→Epic→Legendary→Mythic→Limited→Admin Only with
  equip/owned/locked (Santa LIMITED, owner character ADMIN ONLY).
- LIMITED Santa's Sleigh dealership showcase only during Christmas
  event Dec 18-31 America/Los_Angeles; hidden outside event, owned
  sleigh still garage/equip anytime.
- Naming: "Nitroverse Demo — Stage 74" everywhere; update log entry.

## Nitroverse Demo — Stage 75 (Dec 18) — Admin Money Sync + Admin Audit
- Custom Cash admin→game sync fix. Root causes: periodic sync only
  PUSHED (never pulled, and skipped when local save unchanged), so
  /admin money written to the cloud account never reached a solo game
  (live events only fire in multiplayer rooms); the pagehide push had
  no baseUpdatedAt, so refreshing overwrote the admin change with the
  stale local save; whole-balance newest-wins merge let any local
  earning stamp (road gift, daily +$250) after an admin change erase
  the admin money. Now sync pulls first every few seconds + on focus/visible,
  delta-merges cash against the last-synced baseline (admin money AND
  local earnings both kept), applies + HUD + persists by player ID,
  then pushes only if local differs; pagehide push is conflict-guarded
  and skipped when unchanged; daily no longer stamps cashAt.
- Full admin audit (in-game + /admin, by player ID): money, unlock,
  gift cash/car, score, role, kick/ban/unban, announce, servers,
  codes (server + global), settings, upgrade-all, teleport, heal,
  wanted — end-to-end harness each action's game/cloud effect, clear
  errors. Player grant/giftcar now fall back to the cloud account by
  ID when the player is not live in a room.
- LIMITED cars are NEVER sold in the Dealership at any time (showcase
  removed entirely) — Christmas event reward only; owned sleigh
  equips from Garage.
- Owner code CHANGED in Stage 75: new OWNER_HASH everywhere
  (client + server), old code invalid for redeem / /admin login /
  code signing. New global-code signing pubkey; legacy pubkey kept
  so gift codes created before the change still verify/redeem
  (client + server). Owner device proof on already-unlocked
  devices survives; existing /admin sessions must re-login with
  the new code (session secret derives from the hash).
- Naming: "Nitroverse Demo — Stage 75" everywhere; update log entry.


## Nitroverse Demo — Stage 76 (Dec 18) — /admin Login Fix

- Root cause: Stage 75 confirm-dialog strings in the ADMIN_PAGE template
  literal used single-escaped `\n`, which served a literal newline inside a
  JS string in the panel script — the whole panel script died with a
  SyntaxError. Login itself succeeded (cookie set, /api/admin/me OK, message
  said correct) but `load()` did not exist, so the panel never opened and
  refresh showed the login box again.
- Fix: double-escaped `\\n` in both confirm strings (money + unlock);
  nvLogin wraps load() in try/catch with reload fallback (session cookie
  persists, panel auto-loads on refresh via load() at script end).
- Owner hash/pubkeys unchanged from Stage 75. Naming Stage 76 everywhere.


## Nitroverse Demo — Stage 77 (Dec 18) — Officers Get Out

- Root cause officers never deployed: anti-pin police AI reversed away
  from a near-stopped player, so police cars never slowed below the
  deploy speed threshold within range; chase spawns also landed outside
  deploy range.
- Fix: on foot + wanted (not free roam), police pull up ~300 units away,
  stop, and officers exit (door puff + toast), chase on foot and shoot
  (existing tracer/hearts/cover system). SWAT/armored/military deploy a
  2-officer crew. Hard-ramming a police car (crash tier 2+) sets
  ramDeployT: car stops, officer gets out and fights even if you stay
  driving; officers return to their car if you drive >950 away, enter a
  car, or free roam. On-foot chase spawns land 500-760 away (deploy
  range). Weapon drop/pickup/shoot-back unchanged.
- Naming Stage 77 everywhere; health stage 77.


## Nitroverse Demo — Stage 78 (Dec 18) — Admin Amount Fix

- Root cause "Add $0": parseBigClient/fmtBig regex escapes inside the
  ADMIN_PAGE template literal were single-escaped, so the served page
  got /^(-?d+(?:.d+)?).../ — digits never matched, every typed amount
  parsed to 0, confirm showed Add $0 and nothing was added.
- Fix: double-escaped regexes in served admin script; parseBigClient
  now matches client/server parseBig (plain/commas/$/spaces/suffix
  K-M-B-T-Qa-Qi-Sx-Sp-Oc-No-Dc, invalid suffix = 0). money() guards
  amount <= 0 with a clear error instead of a $0 confirm, sends the
  parsed exact number; server already rejected $0 add/remove.
- In-game slash parseAmt now uses parseBig: /cash 1.5B, /gift NAME 100M.
- Verified served-page parse: 1000000000 -> 1000000000 (+$1B,
  $303B -> $304B), commas/$/suffix cases, admin money add/remove/set
  by player ID end-to-end, health stage 78, admin scripts parse.
- Naming Stage 78 everywhere.


## Nitroverse Demo — Stage 79 (Dec 18) — Character Tier Hearts

- Better character/avatar tier = more max hearts: Common 5 · Rare 6 ·
  Epic 7 · Legendary 8 · Mythic 9 · LIMITED Santa 10 · Admin/Owner 12.
- HUD heart row + character grid (❤️×N per character, equipped count
  line) show max hearts. Equip rescales current hearts proportionally
  (nearest half heart, never kills you); RNG/Santa auto-equip too.
- Damage (explosion -2, officer shots), regen +½/40s, heart pickups +1,
  respawn/home/admin heal all use the tier max. Hearts persist in
  save + cloud (server clamps to tier max; merge keeps higher fraction).
- Naming Stage 79 everywhere; health stage 79.


## Nitroverse Demo — Stage 80 (Dec 18) — Hearts Rebalance ❤️ xN

- Too many hearts in Stage 79 — max hearts rebalanced: Common ❤️ x2 ·
  Rare ❤️ x2.5 · Epic ❤️ x3 · Legendary ❤️ x3.5 · Mythic ❤️ x4 ·
  LIMITED Santa ❤️ x4.5 · Admin Only ❤️ x5 · Owner character ❤️ x7
  (owner is the special one above Admin Only).
- Display: HUD/toasts show ❤️ x current/max (❤️ x5/5, ❤️ x7/7,
  ❤️ x2.5/4.5); character grid shows ❤️ xN max per character.
- Equip rescales current hearts proportionally (nearest half, never
  kills); damage (explosion -2, officer shots -0.5), regen +½/40s,
  heart pickups +1, respawn/home/admin heal all use the tier max.
- Stage 79 saves rescale to the new max keeping the same fraction
  (client migrate + server sanitize, once only); hearts persist in
  save + cloud, merge keeps higher fraction.
- Naming Stage 80 everywhere; health stage 80.

## Nitroverse Demo — Stage 81 (Dec 18) — Graphics Up + Weapon Box + Shoot Cars
- Graphics: facade window texture + windows/trim/cornice/storefronts on all building sides (near LOD), darker asphalt, crisper markings/curbs/crosswalks, contact shadows, stronger sun/contrast/saturation in shader, Chromebook dynamic resolution starts sharper (.92, floor .65, cap 1.0) and still adapts down under load.
- 🔫 WEAPON BOX in Characters: 7 guns (Pistol COMMON / SMG RARE / Shotgun EPIC / Rifle LEGENDARY / Sniper MYTHIC / Minigun SECRET / Owner Gun OWNER ONLY) with damage, fire rate, pellets, range, magazine/reserve. Police drops by unit; pickups save (local + cloud merge, ammo max-merge), equip in box, distinct FP SVG models + hands, recoil/muzzle flash, hold-to-fire autos, R reload. Owner owns all; owner gun stripped for non-owners client + server.
- 🚗 Shooting cars: HP by kind/unit (traffic/parked 30, sedan 45, interceptor 50, SWAT 80, armored 110, military 100, tank 220), sparks/dents, smoke→fire→explosion, tire shots flatten (crawl+pull), engine shots disable. Officer fire damages the player car when driving (P.damage, explosion -2 hearts unchanged); player tire/engine disable caps speed until repair/heal/home.
- 🚔 Exit wanted = nearby police/SWAT deploy immediately (full crew), chase + shoot. Exit spawn beside driver door in a verified-clear spot, FP pitch level — never on/under the car.
- Naming Stage 81 everywhere; health stage 81.
- 🔓 UNLOCK EVERYTHING = everything possible (cars/abilities/characters/weapons/titles/achievements/Battle Pass/quests/secrets/Christmas/profile/max nitro), owner-only only for owner, `unlockedAll` flag auto-upgrades from live rosters every future update; confirm dialogs list counts.
