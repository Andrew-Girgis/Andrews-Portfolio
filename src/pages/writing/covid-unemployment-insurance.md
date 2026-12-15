---
layout: ../../layouts/Article.astro
title: "Household debt, multiple jobs, and unemployment insurance during COVID-19"
date: "2021-11-29"
category: "research"
credit: "Brock University"
figure: odysseus
description: "An undergraduate time-series regression of Canadian unemployment insurance coverage from 2019 to 2021."
---

When the COVID-19 pandemic shut down large parts of the Canadian economy in March 2020, unemployment insurance claims moved faster than almost any other labour-market indicator. What was less obvious in advance was how tightly coverage would move alongside household borrowing and workers holding more than one job.

In an empirical methods study at Brock University, I estimated an ordinary least squares (OLS) time-series regression on 30 monthly Statistics Canada observations running from April 2019 to August 2021—a window chosen to give roughly equal footing before and after the pandemic’s onset. The dependent variable was Canadian unemployment insurance coverage (measured in thousands of persons covered), regressed on two monthly predictors: household personal loan liabilities (in millions of Canadian dollars) and the number of multiple jobholders (in thousands of people).

## A hypothesis half overturned

Going in, I expected opposite signs on the two predictors. Higher personal loan balances should move positively with unemployment insurance if households borrow more when jobs are disrupted. Multiple jobholding, by contrast, seemed likely to move negatively: if more Canadians are working two or more jobs, fewer should be claiming unemployment benefits.

The regression confirmed the first expectation weakly and reversed the second completely:

- **Household personal loans:** β = 0.0823 (p < 0.05)—statistically significant and positive, though smaller than anticipated.
- **Multiple jobholders:** β = 4.0515 (p < 0.0001)—strongly positive and highly significant, moving in the *same* direction as unemployment insurance coverage rather than opposite to it.
- **Overall fit:** R² = 0.801 (80.1%) and adjusted R² = 0.786 (78.6%).

The unexpected positive link with multiple jobholding is a reminder that aggregate labour series rarely behave like tidy textbook thought experiments. Both series moved sharply through the same pandemic shock and uneven reopening, and holding multiple part-time or precarious jobs can coexist with partial income loss and programme eligibility across the broader workforce.

## What a pooled regression cannot isolate

A high R² across 30 monthly observations is not the same as measuring the causal effect of COVID-19. Pooling pre-pandemic and post-pandemic months into a single OLS equation in levels cannot test whether the relationship between debt, multiple jobholding, and unemployment insurance actually changed after March 2020. As I noted in the original report, separating the series into pre-COVID and post-COVID sub-periods and plotting the residuals over time would be necessary to detect structural breaks—and without accounting for time trends or shared macroeconomic shocks, these coefficients should be read strictly as historical correlations rather than causal predictors.
