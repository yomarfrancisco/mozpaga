# Routing replay

Watch the router choose. Two synthetic payments, with the odds behind every decision.

This page is the recorded synthetic routing replay. Every number comes from `GET /api/sandbox/scenario` and `GET /api/sandbox/scenario?payment=SANDBOX-WIDE`. The live belief filter and allocator ran on synthetic banks. Path scoring and the shortlist run in the sandbox. The score on a path is a ranking heuristic. The chance is the modelled probability that the allocated parts land on the first attempt. Live payments still use the desk’s eligible bank pairs. Parallel production evaluation, when it runs, does not change those assignments. It is not live settlement and not a production bank instruction.

```bash
# R22 000, two banks
curl -sS https://www.mozpaga.xyz/api/sandbox/scenario

# R600 000, 15 banks
curl -sS "https://www.mozpaga.xyz/api/sandbox/scenario?payment=SANDBOX-WIDE"
```

<!-- routing-replay -->

## Two banks

A R22 000 payment can go through two banks, North and South. The router compares 23 ways to split it and takes the one with the best chance that both parts land: R14 000 through North and R8 000 through South.

R10 000 lands. North then declines the next amount, so R12 000 is still outstanding. Without that decline the router would send all R12 000 through North. After the decline it sends R5 000 through North and R7 000 through South.

The scenario lists every split the allocator considered, with the chance that both parts land, and the chosen split.

## Many banks

A R600 000 payment is scored across 22,400 paths. A path with too little room scores zero. The screening probe is R100 000. The allocator then places money in R50 000 increments, so a path that cannot carry the probe is left out of this recorded replay even if it could carry a smaller increment. The best eight paths are shortlisted, with one path for each pair of banks and no more than two paths for any one bank. The existing allocator then splits the payment across that shortlist.

The wide scenario records the shortlist with ranking scores, first-attempt chances and room, the best chance for each number of parts, the chosen split, the decline, and the new split with the odds before and after. The first-attempt chance is not the chance that the payment eventually settles after reallocation.

`shortBins` is the histogram of the eight shortlisted ranking scores. Those eight scores sit close to the maximum, so all eight fall in the last of the eight bins: `[0, 0, 0, 0, 0, 0, 0, 8]`.

M1–M7 are synthetic Mozambican banks. S1–S8 are synthetic South African banks. Nested account labels use the same synthetic bank codes.
