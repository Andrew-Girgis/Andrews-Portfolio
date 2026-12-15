---
layout: ../../layouts/Article.astro
title: "When living costs rise, what happens to trade?"
date: "2025-01-17"
category: "research"
credit: "With Yuxin Gong · Rotman Datathon"
figure: odysseus
description: "A cross-country analysis of consumer prices, trade volumes, and supply-chain vulnerability."
---

When groceries, rent, and energy take a larger share of a household’s paycheque, discretionary purchases are usually the first to go. For global supply chains built around steady cross-border demand, that shift at the checkout counter does not stay local for long.

For the 2025 Rotman Datathon, Yuxin Gong and I analysed cross-country macroeconomic and trade indicators compiled from fifteen international organisations—including the World Bank, the International Monetary Fund, the World Trade Organization, the International Labour Organization, and Eurostat—to examine how rising costs of living relate to supply-chain stability and operating costs.

## Framing the variables and models

We grouped the indicators into four categories: cost-of-living measures (the Consumer Price Index with 2010 = 100, annual consumer price inflation, and household final consumption expenditure as a share of GDP and in annual per-capita growth), supply-chain stability metrics (exports and imports of goods and services as shares of GDP, labour force participation, broad money growth, foreign direct investment inflows, net barter terms of trade, transport services, high-technology exports, capital formation, and customs duties), direct supply-chain costs (border-compliance costs for exports and imports and air-freight volume), and broader economic conditions such as unemployment and national income growth. Missing observations were imputed with country-specific averages, and countries with extensive multi-year gaps were dropped.

To test the core link between consumer prices and trade exposure, we focused on three representative series—CPI, exports, and imports—and compared three correlation lenses: a pooled basic correlation ignoring panel structure, a within-country correlation controlling for country-specific effects, and a between-country correlation controlling for time-specific effects. We then paired those panels with regression and time-series forecasting models.

## What the cross-country patterns showed

Across the correlation specifications, rising Consumer Price Index levels were negatively associated with both export and import shares. Our regression and time-series models pointed in the same direction, linking higher consumer price levels with declining trade volumes. Taken together, the patterns are consistent with inflationary pressure squeezing discretionary demand and weakening cross-border goods flows.

From those results, we outlined practical responses on both sides of the market. For businesses facing cost-sensitive buyers, shorter supply chains—direct-to-consumer distribution, localised sourcing and manufacturing closer to end markets, automated demand forecasting, and product mixes weighted toward essentials—can limit exposure to shipping and tariff friction. For policymakers, keeping inflation contained, simplifying border compliance and customs procedures, and investing in logistics infrastructure and workforce training matter more than isolated firm-level fixes.

## Limits of an aggregate view

Working with national macro indicators in a short datathon leaves clear boundaries on what we can claim. Exports and imports as shares of GDP are coarse proxies for firm-level supply-chain stress, and correlation or time-series models cannot untangle direction of causality—supply-chain bottlenecks can push up consumer prices just as readily as high living costs depress import demand. Imputing missing values with country means and dropping data-sparse countries also smooths over abrupt local shocks. Treating these results as diagnostic evidence rather than a causal estimate is the honest reading.
