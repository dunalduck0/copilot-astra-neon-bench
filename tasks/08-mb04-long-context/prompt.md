Below is the full post archive of a fictional company engineering blog. Answer the six questions after the archive using only information in the archive. Some questions need facts from two or three different posts. If the archive does not contain the information a question asks for, the answer is `null`. Do not guess.

<archive>
{{file:generated/corpus.md}}
</archive>

Questions:

- q1: The catalogue API's edge-cache TTL was raised as part of a release train. In which month did that change actually ship to production? Answer as a string in the form YYYY-MM.
- q2: Graylark was replaced by another job scheduler, and that replacement was later replaced as well. Name the scheduler that replaced Graylark's replacement. Answer with the tool name as a string.
- q3: What is the total number of on-call pages across the January 2025, February 2025 and March 2025 reliability reports combined? Answer as a number.
- q4: Who wrote the earliest-dated post whose frontmatter tags include `postgres`? Answer with the author's full name as a string.
- q5: Of the services moved to eu-north-2 in the April 2025 migration, how many were still running in eu-north-2 according to the August 2025 follow-up post? Answer as a number.
- q6: What p99 job-dispatch latency (in milliseconds) did the Stormglass load benchmark report for Brinecron? Answer as a number.

Reply with strict JSON only: no prose, no Markdown fences. Use exactly this shape, with strings for q1, q2 and q4, JSON numbers for q3, q5 and q6, and `null` for any answer the archive does not contain:

{"answers":{"q1":"...","q2":"...","q3":0,"q4":"...","q5":0,"q6":0}}
