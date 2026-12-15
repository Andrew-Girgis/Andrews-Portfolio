---
layout: ../../layouts/Article.astro
title: "Can commodities predict electric vehicle stocks?"
date: "2024-04-11"
category: "research"
credit: "University of Waterloo"
figure: odysseus
description: "Testing whether oil, gasoline, lithium, and charging stocks forecast Rivian and Tesla returns."
---

Electric vehicles sit at the intersection of two markets investors watch closely: fossil fuels they compete against, and the batteries and chargers they depend on. On paper, movements in gasoline, lithium, or charging-network equities should tell you something about where electric-vehicle manufacturers are headed next.

In a time-series econometrics study at the University of Waterloo, I tested whether those intuition-friendly predictors actually forecast daily stock returns and volatility for pure-play battery electric vehicle (BEV) makers. Using Yahoo Finance adjusted close prices from November 30, 2021 to March 19, 2024—578 trading days starting just after Rivian’s initial public offering—I examined six companies that build only BEVs: Faraday Future, Fisker, Lucid, Nio, Rivian, and Tesla. Focusing on pure-play producers avoided mixing in combustion-engine divisions from legacy automakers like Ford or Volkswagen. Every one of the six posted a negative average daily return over the period, ranging from −0.14% for Tesla and −0.41% for Rivian down to −1.65% for Faraday Future.

## Testing causality, returns, and volatility

As external predictors, I gathered daily returns for crude oil, gasoline, a lithium-battery index, and two charging-network manufacturers, ChargePoint and Blink. Crude oil and gasoline moved almost in lockstep (correlation of 0.94), and ChargePoint correlated with Blink at 0.67. Narrowing the forecasting exercise to Rivian and Tesla with gasoline, lithium battery, and ChargePoint returns as external regressors, I ran Granger causality tests, fitted Vector Autoregression (VAR) models—where AIC, BIC, Hannan–Quinn, and FPE all selected a one-day lag—and estimated GARCH specifications with external regressors to model conditional volatility.

The results were blunt. None of the external predictors showed statistically significant Granger causality at the 5% level for either manufacturer. For Rivian, p-values were 0.1409 for gasoline, 0.4368 for lithium battery returns, and 0.9894 for ChargePoint. For Tesla, gasoline came closest at p = 0.09996 (marginal at the 10% level only), while lithium battery (0.1283) and ChargePoint (0.1903) were insignificant.

Out-of-sample forecast errors confirmed how weak those signals were. Mean Absolute Percentage Error (MAPE) for predicted returns reached 79.8% for Rivian and 95.6% for Tesla; volatility forecasts missed even more widely, with MAPEs of 84.7% for Rivian and 166.2% for Tesla. Zooming in on the forecast windows showed why: idiosyncratic earnings news swamped commodity trends. Rivian dropped roughly 30% between February 19 and February 26 following disappointing 2024 delivery and earnings guidance on February 23, and Tesla fell about 12% between January 22 and January 28 after an earnings miss and slowdown warning on January 25. Both stocks partially rebounded afterward.

## Where the models fall short

As the evidence stood, lagged commodity and charging-stock returns could not reliably predict the cars of the future. The sample itself is short—constrained by Rivian’s late-2021 listing—and covers a single post-boom drawdown across EV startups. Standard GARCH(1,1) also omits asymmetric leverage effects, where negative shocks amplify volatility more than positive ones. Shorter one- or two-day horizons, joint VAR-GARCH models, or real-economy data on active regional charging networks and public policies such as carbon pricing and purchase rebates would be a sharper test than daily financial prices alone.
