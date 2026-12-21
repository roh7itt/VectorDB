# VectorDB Java migration and launch

**Release hold.** Keep this revision local until the owner explicitly requests deployment. Do not push, trigger a deploy, publish Firebase rules or change production settings. The main branch auto-deploys to Render.

Build a public AI-powered website where visitors can upload documents, search by meaning and ask questions with citations. Keep the interactive vector map and algorithm comparisons. Complete the Java migration first, redesign the interface second, and deploy the tested app to Render last.

## Guest and registered access

- Offer Google sign-in through Firebase Auth alongside email and guest access. Exchange the Google provider ID token with Supabase Auth so workspace ownership continues to use the existing user UUID and row policies. Keep secrets out of the browser.

- Guests can upload, search and chat immediately in a private temporary session. Show when their work expires and offer registration to save it.
- Registered users can sign in from another device and reopen saved documents and conversations. Store account data outside the Java process so it survives restarts.
- Verify that a guest session expires, that saved work survives a restart and that signing out on a shared device hides the previous user's documents and chat history.

## Public document workflow

Keep standalone PDF question generation in the browser. Preserve page references, distinguish self-review from automatically scored questions, and export a separate answer key. Include Person throughout the lab, import validation and category analytics.

1. Explain where document text will be processed and how long it will be kept before upload.
2. Accept a document, split its text into chunks and create embeddings. Show when indexing finishes or fails.
3. Search only the current visitor’s documents. Show matching excerpts and let the visitor open each source cited in an answer. Say when the documents lack enough evidence.
4. Support deletion. Ensure deleted chunks no longer appear in search or answer context.

Test with two separate browsers. Upload a unique sentence in one, verify a cited answer there and confirm the other cannot list, search, retrieve or delete it. Limit uploads and AI requests. Keep vector exploration available during model outages. A release with disabled public AI features is incomplete.

Use the extracted project as the working copy. Keep [Your-OWN-AI](https://github.com/perryvegehan/Your-OWN-AI) as the reference. Push only to the approved private [VectorDB repository](https://github.com/roh7itt/VectorDB). Preserve attribution and check reuse rights before public release.

## 1. Migrate the backend to Java

Use Java 21 as the proposed baseline. Review the draft in `Index.java` and the extracted records in `demo.json` against `main.cpp`. Keep the original source available until the replacement passes the checks below.

- Preserve the 20 original 16-dimensional vectors and 35 examples for Music, Science, Travel, Nature, Art, History and Person. Keep the map, category buttons and insert menu in sync. Keep model-generated document embeddings in a separate index with their own dimension.
- Support brute force, KD-tree and HNSW search with cosine, Euclidean and Manhattan distance. Rank by increasing distance. Report actual timings in microseconds.
- Preserve the JSON contracts used by `index.html`. Validate dimensions, finite values, request sizes and result counts. Return clear errors for invalid input. Keep reads and index updates consistent under concurrent requests.
- Preserve local Ollama support. Split documents into chunks, embed with `nomic-embed-text`, retrieve the closest chunks and answer with `llama3.2`. Show sources. Keep demo search usable when Ollama is unavailable.

| Workflow | Existing routes |
| --- | --- |
| Search and inspect | GET `/items`, `/search`, `/benchmark`, `/hnsw-info`, `/stats`, `/status` |
| Edit vectors | POST `/insert`, DELETE `/delete/{id}` |
| Manage documents | POST `/doc/insert`, GET `/doc/list`, DELETE `/doc/delete/{id}` |
| Retrieve and answer | POST `/doc/search`, `/doc/ask` |

**Verification** — Compare KD-tree results with brute force for all metrics, including ties and zero vectors. Measure approximate HNSW recall against the same queries. Test insertion, deletion, empty indexes, malformed requests and Ollama failure. Verify a document answer with a known source. Document reproducible build, test and startup commands in `README.md`.

## 2. Redesign the interface

Use VectorDB branding. Make the search field, example queries and results the main focus. Keep algorithm, metric and result count easy to adjust. Label keyword-based demo vectors separately from model embeddings.

- Searching for “sushi” should show ranked matches, highlight them on the 2D PCA map and display elapsed time. Compare all three algorithms against the same query.
- On wide screens, place controls beside the map and results. On phones, show search and results first, followed by the map and benchmarks. Allow vertical scrolling.
- Use visible keyboard focus, labeled controls, readable contrast and text labels alongside category colors. Provide loading, empty, offline and error states. Render user and model text safely.
- Use relative API URLs. Remove the fixed localhost address. Explain when edits expire and who can see them.

**Verification** — Test at phone and desktop widths, with keyboard navigation and with Ollama offline. Confirm that adding or deleting a vector refreshes the results, counts and map.

## 3. Deploy to Render

Use the approved free web service in **My Workspace**. Render fits a Java process that keeps its index in memory between requests. Serving the UI and API together avoids a separate frontend deployment on Vercel.

- Package the tested Java service in Docker. Bind to `0.0.0.0` on the supplied `PORT`, with 8080 as the local default. Provide a health check independent of Ollama.
- Keep credentials, local documents and build outputs out of Git. Review the files before pushing. Confirm Render can read the private repository.
- Assume in-memory changes disappear on restart. Protect visitors from reading or deleting one another’s data. Keep model credentials on the server.
- Check the deployed HTTPS page, health check, seeded search and benchmark. Verify the agreed document behavior. Record the live URL, deployed commit, checks and known limits. Report any blocked step clearly.

## Zero-cost deployment

The total budget is $0. Use only free plans for hosting, authentication, storage, embeddings and chat. Avoid paid overages, automatic upgrades and expiring trials. Verify the limits before launch. Stop requests at quota, explain when users can retry and preserve saved work. Test this behavior without exhausting the real quota.

## Cloud AI and storage

Use free cloud services for public embeddings and chat. Keep Ollama as an optional local development mode. Before upload, name the provider, explain its data handling and tell visitors which text leaves the app.

1. The Java backend verifies the session or account and enforces upload and request limits. Keep provider keys in server environment variables. Exclude private content from logs.
2. Send document chunks for embedding. Store the model identifier and dimension with each index. Keep guest data temporary. Use managed authentication and durable storage for registered users.
3. Embed each question with the same model. Search only the owner's vectors and send the question and relevant excerpts to the chat model. Verify citation IDs against the retrieved sources before displaying them.
4. Verify provider eligibility, privacy terms and free quotas before connecting real users. Test the full hosted workflow with a synthetic document. If a free service cannot meet the requirements, report the gap and keep billing disabled.
