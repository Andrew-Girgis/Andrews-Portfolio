---
layout: ../../layouts/Article.astro
title: "What does a master’s degree add to earnings?"
date: "2022-10-01"
category: "research"
credit: "Research with Tanner Markusich"
figure: odysseus
description: "How a question about work experience became an exercise in interpreting a regression."
---

What happens to your income if you spend two years in graduate school while a classmate goes straight to work?

The first problem we ran into was the data. Statistics Canada reported average earnings by degree and gender. We had no way to tell how long each person had worked. We kept only fields of study with data for all four groups. That ruled out engineering, for example, because the table lacked earnings for women in that field.

## Reading the model

We allowed the difference between degrees to vary by gender. In R, the model can be written like this.

```r
model <- lm(income ~ masters * male, data = earnings)
summary(model)
```

The two indicators record whether the group held a master’s degree and whether the group was male. The asterisk includes both indicators and their interaction.

For women, the estimated difference between degrees was $14,876. For men, the model added another $1,336 to that difference. The uncertainty around the interaction was large enough that we couldn’t establish a difference between the two groups.

The original question is still open. The comparison leaves out both the income a student gives up while studying and the experience a classmate gains in those years.
