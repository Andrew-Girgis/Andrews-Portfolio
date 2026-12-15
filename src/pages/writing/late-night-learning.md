---
layout: ../../layouts/Article.astro
title: "What late-night logins tell us about student grades"
date: "2023-12-15"
category: "research"
credit: "With Adrian Safati and Sanjhanaa Shankar · University of Waterloo"
figure: odysseus
description: "Eleven years of University of Waterloo learning-platform logs and what 2 a.m. study sessions correlate with."
---

Every university student knows the feeling of refreshing a course portal at three in the morning before a deadline. Less clear is whether late-night studying is simply a harmless preference for night owls or a reliable warning sign in the gradebook.

With Adrian Safati and Sanjhanaa Shankar, I analysed eleven years of anonymised access logs from the University of Waterloo’s LEARN platform—spanning Fall 2011 through Fall 2022—paired with binned end-of-term grades on a 1–20 scale. We tracked overall platform time and late-night logins between 2 a.m. and 6 a.m., combining mixed-effects modelling with six machine learning regression algorithms.

## Pandemic shifts and atypical late nights

Total time spent on LEARN rose steadily across the decade. Usage dipped in Winter and Spring 2020 when COVID-19 arrived and academic requirements were relaxed, then surged in Fall 2020 as hybrid and remote courses moved lecture recordings and Zoom links online. Late-night logins stayed steady from 2012 through 2019, dropped sharply in Winter 2020, and spiked in Fall 2020 as remote schedules loosened and international students joined classes from other time zones.

In our mixed-effects models, late-night logins were negatively associated with end-of-term grades. The drop was sharpest for students whose late-night study was *atypical*: within that group, each late-night session corresponded to a 0.75% fall in GPA. Course load correlated positively with grades, likely reflecting selection—struggling students or those balancing outside commitments tend to enrol in fewer courses.

## Comparing six predictive models

We evaluated six models on Mean Absolute Error (MAE), Root Mean Squared Error (RMSE), and R² when predicting binned grades:

- **Support Vector Regression (SVR):** MAE = 0.89, RMSE = 1.16, R² = 0.56
- **Neural Network** (three 100-node ReLU hidden layers): MAE = 0.90, RMSE = 1.16, R² = 0.55
- **XGBoost:** MAE = 1.078, RMSE = 1.51, R² = 0.44
- **Random Forest:** MAE = 1.080, RMSE = 1.52, R² = 0.44
- **GPBoost** (mixed-effects tree ensemble): MAE = 1.23, RMSE = 1.74, R² = 0.42
- **Random Forest II** (fixed-effects variant): MAE = 1.64, RMSE = 2.17, R² = 0.10

SVR edged out the neural network and clearly outperformed the tree ensembles, though GPBoost remained useful for inspecting feature interactions. Building on the atypical-behaviour finding, we recommended non-punitive supports: gentle in-platform nudges calibrated to each student’s usual schedule, sleep-habit outreach, and small incentives—such as a 1% bonus mark—for self-imposed deadlines so students with jobs or caregiving schedules are not penalised for irregular hours.

## Reading log data carefully

Access logs show when a browser hits a server, not why a student is awake. Observational data cannot distinguish whether late-night sessions *cause* lower grades through sleep loss or merely mark last-minute cramming on difficult material. Waterloo server timestamps also conflate local night owls with remote international students working in daylight after 2020, and an R² of 0.56 leaves nearly half the variation in binned grades unexplained.
