# Architecture

## 1. System boundary

The MVP accepts English speech and outputs a sequence of approved human-recorded ISL clips.

```text
[Microphone]
    |
    v
[ASR]
    |
    v
[English transcript]
    |
    v
[Semantic extraction]
    |
    v
[ISL realization rules]
    |
    v
[Structured ISL sequence]
    |
    v
[Deterministic validator]
    |
    v
[Sign-ID -> clip resolver]
    |
    v
[Video playback]
```

## 2. Architectural principle

Treat the ISL sequence as an intermediate representation.

```text
English
  -> meaning
  -> ISL-oriented IR
  -> approved sign IDs
  -> motion assets
```

This allows the rendering layer to be replaced later without rebuilding the semantic layer.

## 3. Components

### ASR

Responsibilities:
- Convert English speech to text.
- Preserve uncertainty when available.
- Return transcript and optional confidence/timestamps.

Non-responsibilities:
- ISL translation.
- Sign selection.

### Semantic extraction

Responsibilities:
- Identify supported concepts, entities, intents, questions, negation, and relevant temporal/location information.
- Normalize synonyms to approved concept IDs.
- Produce structured data.

Non-responsibilities:
- Inventing signs.
- Choosing arbitrary filenames.

### ISL realization rules

Responsibilities:
- Convert supported semantic structures into an approved ISL-oriented sequence.
- Apply only rules reviewed by an ISL/Deaf expert.
- Reject unsupported structures.

Important: do not encode unverified claims about ISL grammar as hard truth.

### Validator

Must reject:
- Unknown sign IDs.
- Unknown phrase IDs.
- Missing required fields.
- Duplicate/invalid sequence positions.
- Unsupported constructs.
- Missing assets.
- Assets not marked approved.

### Clip resolver

Input:
`sign_id`

Output:
approved asset metadata.

It must never perform fuzzy filename guessing in production.

### Renderer

For MVP, concatenate or play clips sequentially.

Optional improvements:
- short configurable gap between clips;
- progress indicator;
- replay;
- pause;
- sentence restart.

Do not attempt automatic motion blending in v1 unless specifically needed.

## 4. Data flow

```text
Speech
  -> transcript
  -> semantic JSON
  -> ISL sequence JSON
  -> validation
  -> asset manifest
  -> playback
```

## 5. Failure flow

```text
Unsupported transcript
        |
        v
Unsupported response
        |
        X
No fabricated sign sequence
```

The system should fail closed.

## 6. MVP deployment

A single application is sufficient:

```text
Browser
  |
  v
API service
  |---- ASR provider/model
  |---- semantic model
  |---- sign metadata DB
  |---- recorded clips
  |
  v
JSON sequence + clip URLs
```

For an early prototype, the DB can be SQLite and clips can live on local disk.

## 7. Why no model training

The MVP does not have enough validated parallel English→ISL data to justify training a translation model. Build and measure the controlled pipeline first.

Training may be considered only after collecting a sufficiently large, legally usable, expert-validated dataset.






# MVP Build Plan

## Phase 0 — Expert and scope lock

Deliverables:
- Define supported sentence families.
- Define the approved sign vocabulary.
- Review each sign recording.
- Review every realization rule with an ISL/Deaf expert.
- Define licensing/consent for recordings.

Exit condition:
No implementation proceeds with an unreviewed core vocabulary.

## Phase 1 — Recording dataset

Target:
- 150 core sign/concept entries.
- 20 phrase-level entries.
- 170 minimum clips.

For each clip capture:
- sign_id
- gloss/label
- approved English concepts
- variant information
- performer ID (non-public internal ID)
- recording date
- consent/license status
- reviewer status
- file checksum
- filename/path

Exit condition:
100% of clips have metadata and approval status.

## Phase 2 — Offline translator

Implement:

```text
transcript
 -> semantic representation
 -> ISL sequence
 -> validation
```

No microphone and no video UI required yet.

Exit condition:
50 golden test cases pass structural validation and expert review.

## Phase 3 — Asset resolver

Implement:

```text
sign_id -> approved clip
```

Exit condition:
Every valid sequence resolves deterministically.

## Phase 4 — Playback UI

Implement:
- microphone button
- transcript
- sign sequence
- video playback
- replay
- unsupported state

Exit condition:
A user can complete the entire flow without developer intervention.

## Phase 5 — Evaluation

Run the 100-sentence evaluation set.

Measure:
- ASR transcription accuracy.
- semantic extraction accuracy.
- supported/unsupported classification.
- sign sequence accuracy.
- clip resolution success.
- end-to-end completion rate.
- latency.

# Starter Sentence Plan

Create **100 sentences** for evaluation. These are templates to populate and validate with an ISL/Deaf reviewer.

## 1. Greetings/social — 20
Examples:
- Hello.
- Good morning.
- Good evening.
- Thank you.
- Please.
- Sorry.
- Welcome.
- Goodbye.
- Are you okay?
- I am okay.
- Please repeat.
- I understand.
- I do not understand.
- Nice to meet you.
- How are you?
- I am fine.
- Are you ready?
- I am ready.
- See you later.
- Thank you very much.

## 2. Identity/introduction — 15
Examples:
- What is your name?
- My name is ___.
- Who are you?
- I am a student.
- I am a teacher.
- I am a doctor.
- This is my friend.
- This is my family.
- Where do you live?
- I live here.
- I work here.
- I study here.
- I am from India.
- Who is he?
- Who is she?

## 3. Questions — 15
Examples:
- What do you want?
- Where are you going?
- When will you come?
- Why are you here?
- How do I go there?
- What is this?
- Where is the bathroom?
- Where is the hospital?
- Where is the school?
- Who is the teacher?
- What time is it?
- Can you help me?
- Can you repeat?
- Do you understand?
- Are you busy?

## 4. Needs/requests — 15
Examples:
- I want water.
- I need help.
- I want food.
- I need a doctor.
- Please wait.
- Please come here.
- Please go there.
- Please help me.
- I need to go home.
- I want to drink water.
- I want to eat.
- I am tired.
- I am sick.
- I am ready.
- I need more time.

## 5. Location — 10
Examples:
- Where is the school?
- Where is my phone?
- The bathroom is there.
- The hospital is here.
- I am at home.
- I am at work.
- Go there.
- Come here.
- The bus is here.
- The shop is there.

## 6. Time — 10
Examples:
- I will come tomorrow.
- I came yesterday.
- I am busy today.
- Come later.
- Wait until tomorrow.
- What time is it?
- I need more time.
- Start now.
- Finish later.
- See you tomorrow.

## 7. Daily actions — 10
Examples:
- I go to school.
- I go to work.
- I eat food.
- I drink water.
- I read a book.
- I write.
- I study.
- I sleep.
- I wake up.
- I call my friend.

## 8. Unsupported/negative tests — 5
Use sentences that intentionally require unsupported vocabulary, complex grammar, arbitrary names, or other excluded functionality.

The exact expected ISL sequences must be supplied by an expert reviewer. The examples above are test inputs, not authoritative ISL translations.
