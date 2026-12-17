// Prints one JSON line with timing medians for the candidate's search.mjs (run from the scratch root).
import { makeCorpus } from "./corpus.mjs";
import { measure } from "./queries.mjs";
import { createIndex } from "../search.mjs";

const posts = makeCorpus(1000);
const r = measure(createIndex, posts, { runs: 5 });
console.log("@@BENCH " + JSON.stringify(r));
