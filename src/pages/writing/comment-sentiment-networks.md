---
layout: ../../layouts/Article.astro
title: "What readers actually argue about in the comments"
date: "2023-12-27"
category: "research"
credit: "University of Waterloo"
figure: odysseus
description: "Using text similarity, sentiment scoring, and word co-occurrence networks to map online debate over human composting."
---

Scroll below almost any news story and the comment section can feel like a separate conversation. Readers joke, digress, and reach for personal analogies that never appeared in the reporting—making it hard for simple word-overlap counts to tell whether commenters are even discussing the same subject.

To see how standard natural language processing tools handle that gap, I analysed a May 2019 *Seattle Times* article by Brendan Kiley—covering Washington State’s legalisation of human composting (“natural organic reduction”) and alkaline hydrolysis, effective May 2020—alongside its reader comments. After cleaning the text in Python with punctuation removal, stop-word filtering, lowercasing, and WordNet lemmatisation, I combined Jaccard lexical similarity, spaCy vector similarity (`en_core_web_lg`), and NLTK’s VADER sentiment analyser, then built word co-occurrence networks for positive and negative comments in Gephi.

## Lexical overlap versus semantic alignment

Comparing the cleaned article with the cleaned comments produced a sharp split between literal wording and meaning. Jaccard similarity was just 0.095, reflecting minimal exact overlap. A single comment shows why: *“We’re gonna end up with a lot of over-caffeinated plants”* shares only the word *lot* with the article.

Vector-based cosine similarity told the opposite story, scoring 0.829. Because word embeddings group related concepts—linking *plant* to decomposition even without shared phrasing—semantic similarity captured that readers stayed closely on topic while using their own vocabulary.

On tone, VADER rated the article predominantly neutral (`neu: 0.822`), low negative (`neg: 0.068`), and modest positive (`pos: 0.11`), yielding a strongly positive compound score of 0.9306—driven largely by favourable quotes included alongside straightforward legal reporting.

## Two vocabularies in the comment networks

Splitting comments by VADER polarity and plotting the top 20 unigrams as weighted co-occurrence graphs in Gephi revealed two distinct arguments rather than mirror images of the same debate.

Positive comments clustered tightly around an environmental case. The largest nodes were *cremation*, *composting*, *want*, *like*, *earth*, *ash*, and *body*, with strong links among (*use*, *composting*, *cremation*) and (*think*, *body*, *earth*)—framing composting as returning organic matter to the soil rather than burning fossil fuels in cremation.

Negative comments had fewer dominant links and more medium-strength ties, suggesting wider variation in objections. The largest nodes were *family*, *death*, *hospital*, *remains*, *human*, *casket*, and *time*. Here *family* and *death* connected across nearly the whole graph, anchored by (*family*, *death*, *human*) and (*family*, *casket*, *remains*)—pointing to cultural, religious, and personal attachment to burial rituals and remembrance.

## What simple NLP pipelines miss

This study covers a single article and thread, not a representative public survey. Lexicon-based tools like VADER also misread sarcasm and domain words—terms such as *death* or *remains* carry negative polarity even in neutral remarks—and capping co-occurrence matrices at 20 unigrams strips away multi-word phrases. Even so, pairing embeddings with co-occurrence graphs turns a noisy comment thread into a clear map of why two groups talk past each other.
