# Pass arguments with ARGS, for example: make validate ARGS=--auto-fix
RUN = uv run main.py
ARGS =

.DEFAULT_GOAL := help
.PHONY: $(shell sed -n 's/^\([a-z0-9-]*\):.*/\1/p' $(firstword $(MAKEFILE_LIST)))

help: ## List all targets
	@if [ -t 1 ]; then bold=$$(tput bold); plain=$$(tput sgr0); fi; \
	awk -F': ## ' -v bold="$$bold" -v plain="$$plain" ' \
	  /^##@ / {printf "\n%s%s%s\n", bold, substr($$0, 5), plain} \
	  /^[a-z0-9-]+: ## / {printf "  %-16s %s\n", $$1, $$2}' $(firstword $(MAKEFILE_LIST))
	@printf '\nPass arguments with ARGS: make test ARGS="-k name"\n'

##@ Run

serve: ## Start the local web app and API (ARGS="--port 8766")
	$(RUN) serve $(ARGS)

serve-hosted: ## Start the public server, set up by UH_* variables
	$(RUN) serve-hosted

##@ Deck

sync: ## Write the Anki deck to build/ and validate
	$(RUN) sync

source-to-anki: ## The same as sync
	$(RUN) source-to-anki

validate: ## Validate the data files (ARGS=--auto-fix)
	$(RUN) validate $(ARGS)

anki-edits: ## List the edits made in Anki, from build/ (ARGS="--apply 1,3")
	$(RUN) anki-edits $(ARGS)

##@ Checks

check: ## Run all checks, stop after a group that fails
	$(RUN) check

check-release: ## Short check for a commit of only a deck version
	$(RUN) check-release

format-check: ## Check the Python format
	$(RUN) format-check

lint: ## Lint the Python code
	$(RUN) lint

typecheck: ## Check the Python types
	$(RUN) typecheck

test: ## Run the Python tests (ARGS="-k name")
	$(RUN) test $(ARGS)

web: ## Run all checks of the web app
	$(RUN) web

site: ## Check and build the project site
	$(RUN) site

test-e2e: ## Run the browser tests (ARGS="-g name")
	$(RUN) test-e2e $(ARGS)

commit-messages: ## Check commit messages (ARGS=<git range>, default: not on origin/main)
	$(RUN) commit-messages $(ARGS)

##@ Write code

fix: ## Format and fix lint errors
	$(RUN) fix

format: ## Format the Python code
	$(RUN) format

gen-api: ## Write the API schema and the TypeScript types
	$(RUN) gen-api

##@ Release

app-notes: ## Print the release text of the app (ARGS=app/v<version>)
	$(RUN) app-notes $(ARGS)

bump-version: ## Bump the version (ARGS="[major|minor|patch] [--dev]")
	$(RUN) bump-version $(ARGS)

check-apkg: ## Test a release file (ARGS="<new .apkg> <old .apkg>...")
	$(RUN) check-apkg $(ARGS)

test-image: ## Build the Docker image and test it
	$(RUN) test-image
