---
layout: ../../layouts/Article.astro
title: "What do governments pay for digital skills?"
date: "2026-10-05"
category: "publication"
status: "Under review"
credit: "With Anindya Sen, Daniel Henstra, David Eaves, Santiago Ventura Coello, and Dhruv Mehndiratta · Government Information Quarterly"
figure: odysseus
description: "An analysis of roughly 1,500 public service job postings across Australia, Canada, and the United Kingdom."
---

Governments publish ambitious digital strategies, yet recruitment boards tell a quieter story. When a ministry advertises for a policy analyst or a programme manager, does it actually ask for Python, SQL, or cloud tools—and do those postings sit higher on the pay scale?

To find out, we collected roughly 1,500 public service job advertisements across two waves, from October to December 2025 and May to June 2026. Using custom Python scrapers, we gathered postings from the U.K. Civil Service, all six Australian state governments, and six Canadian provinces (Alberta, British Columbia, Manitoba, Nova Scotia, Ontario, and Saskatchewan). We focused on mainstream analytical and managerial work—policy, business, financial, economic, data, and project roles—rather than specialist IT or cybersecurity jobs, separating 1,031 analyst and related postings from 482 management postings.

## Coding skills and posted pay

Our composite coding indicator—flagging mentions of Python, R, SQL, Power BI, Tableau, or Microsoft Azure—appeared in 22% of U.K. analyst postings, 20% of Canadian postings, and 14% of Australian postings. Concentration was highest in Data Analyst roles: U.K. vacancies frequently requested Power BI (46.7%), SQL (40%), Azure (37.8%), and Python (22.2%); Australian postings stood out for R (16.1%); and Canadian postings most often listed SQL (20%), Python (12%), and Power BI (12%).

Converting salaries into Canadian dollars and estimating log-salary OLS regressions, we controlled for education, non-digital skills, occupation, seniority, jurisdiction, and collection wave. Across pooled analyst specifications, coding mentions were associated with posted salaries roughly 4% to 7% higher—and postings requesting two or more tools carried larger differentials than single-tool postings. Among the 482 management postings (averaging roughly CAD $114,000), coding appeared in only 7.5% of advertisements, yet corresponded to differentials of roughly 12% to 14%.

Established competencies kept their value alongside technical tools. Leadership, negotiation, analytical ability, and senior titles remained positively associated with salary, whereas explicit mentions of Excel carried a negative association of roughly 8% to 12%, likely reflecting the more routine roles where spreadsheet software is still specified by name.

## What “AI” means in a posting

Postings mentioning artificial intelligence also offered higher pay—roughly 6% to 10% in pooled analyst models, and around 21% in management roles, where only 2.7% referenced AI. Reviewing all 40 AI-coded postings showed why that is not a pure technical premium: only 20% involved building or delivering AI systems, 25% covered AI policy or governance, 45% involved AI embedded in existing platforms such as ServiceNow, and 10% listed AI only as adjacent context.

## What the postings cannot prove

Because public service pay is set through formal classifications, collective agreements, and specialist allowances—such as the U.K. Government Digital and Data pay framework—these estimates are conditional differentials rather than causal wage returns to individual skills. The sample also pairs a national civil service in the U.K. with subnational governments in Canada and Australia, and narrows to 170–362 observations in country-specific analyst models. The data offer a snapshot of stated hiring demand, not a measure of who was ultimately hired.
