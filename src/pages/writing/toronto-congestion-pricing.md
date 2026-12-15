---
layout: ../../layouts/Article.astro
title: "What four cities can teach Toronto about congestion pricing"
date: "2026-10-24"
category: "essay"
figure: odysseus
description: "Separating observed international results from local modelling, legal constraints, and transit trade-offs in Toronto."
---

Debates over road pricing in Toronto usually borrow someone else’s headline. Supporters point to quieter streets in Stockholm or Manhattan; critics cite London’s early operating costs or suburban pushback. Both sides often blur two different things: what other cities actually observed, and what a local model has to assume for Toronto.

To keep them separate, I reviewed five congestion-pricing schemes across four cities—New York, London, Stockholm, and Singapore (1975 and 1998)—alongside City of Toronto open traffic counts, a mesoscopic simulation of three downtown cordons, and Ontario’s statutory rules.

## What other cities actually observed

Across all five cases, charging drivers reduced entries into the priced zone. In London’s first year (2003), inbound cars fell 33% and all four-or-more-wheel vehicles fell 18% from 2002. Stockholm’s 2006 trial cut cordon crossings by 22% (roughly 20% sustained), shrinking morning queues by a third and afternoon queues by half. Singapore’s 1975 paper-licence scheme cut morning-peak cars by 73% and all vehicles by 44% between 07:30 and 10:15; its 1998 electronic per-passage system cut expressway traffic another 15% and lifted speeds from 35 to 55 km/h. In New York’s first year (2025), observed reports put entries down 8% to 14%, an NBER synthetic-control study estimated cordon-area speed gains of 11%, and preliminary MTA accounts reported US$700.5 million in tolls, US$139.2 million in operating costs, and US$562.0 million net.

The operational record carries sharper warnings. Volume and delay diverge: London’s congestion relief eroded from 30% in 2003 to 8% by 2006 even while traffic stayed down, as freed road space was reallocated. Early operating costs also matter—London spent 76% of revenue on operations in year one (falling to 35% by 2015/16) and drew 27% of FY2007/08 revenue from penalties, whereas New York’s automated tolling ran near 20%. Durable schemes relied on regular transit rather than fringe parking: London added roughly 23% more bus service (AM-peak bus ridership rose 38%), Stockholm added 197 buses before launch, and Singapore’s 10,000-space park-and-ride went largely unused while regular buses raised their mode share from 33% to 46%.

## Where Toronto is different

Manhattan and Stockholm sit behind water choke points; downtown Toronto has open street grids to the north and west. Using City Centreline data, OpenStreetMap, and SUMO mesoscopic simulation calibrated on weekday turning-movement counts (holding out 20% of intersections for validation), my local modelling compares three candidate boundaries—Bathurst–Bloor–Parliament, Bathurst–Bloor–Don River, and Dufferin–CP Rail–Don River—so diversion is simulated on local streets rather than assumed away.

Because Toronto has no observed toll, behavioural response is anchored rather than estimated locally: an 11% base drop at an equivalent C$12.58 peak fee (within New York’s 8%–14% range, testing up to Stockholm’s 22%), with collections built bottom-up from simulated trips. Open City counts exclude expressways, rerouting is one-shot rather than equilibrium, and street counts cannot identify payers by income—though a 2018 Pembina Institute study of Transportation Tomorrow Survey data found most drivers affected by a proposed Gardiner and DVP toll had above-median incomes, while lower-income payers carried a heavier relative burden.

The binding constraint is legal. Ontario’s *Get It Done Act* (2024) barred provincial highway tolls without an Act, and the *Plan to Protect Ontario Act* (2025) re-enacted section 41 of the *City of Toronto Act*, removing the City’s power to toll highways ahead of the Gardiner and DVP’s scheduled Fall 2027 provincial transfer. As in Stockholm—where support rose from 55% opposed before the trial to 53% in favour afterward, though suburbs still voted 40% yes—any Toronto trial needs provincial legislation first, visible transit before day one, and transparent reporting of both delay and who pays.
