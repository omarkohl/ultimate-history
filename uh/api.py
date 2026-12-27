import asyncio
import json
import re
import threading
import uuid
from collections.abc import AsyncGenerator, Callable
from dataclasses import replace
from datetime import UTC, datetime
from html import unescape
from pathlib import Path
from typing import Annotated, Any
from urllib.parse import quote

from fastapi import (
    APIRouter,
    Depends,
    FastAPI,
    Form,
    Query,
    Request,
    Response,
    UploadFile,
)
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, ConfigDict, StringConstraints
from starlette.exceptions import HTTPException as StarletteHTTPException
from starlette.middleware.sessions import SessionMiddleware

from uh.auth import AccessMiddleware, Hosting, auth_router, user_of
from uh.cards import cards_of
from uh.changeset import Changeset, Errors, Marks, Result, Texts, fields_of
from uh.dates import year_of
from uh.draft import PICTURE, Key
from uh.drafts import DraftError, Drafts, Pending, Person
from uh.feedback import MAX_CONTACT, MAX_TEXT, Feedback, TooManyError
from uh.history import History
from uh.index import QueryError
from uh.languages import read_wording, tag_names
from uh.localize import localize
from uh.mail import Mailer
from uh.middleware import SecurityMiddleware, error_body
from uh.model import (
    LANGUAGES,
    MAX_IMPORTANT,
    TARGET_KINDS,
    Dataset,
    Language,
    Note,
    NoteType,
    Relation,
    guid_of,
    note_id,
)
from uh.note_models import read_note_model
from uh.publish import Publisher
from uh.store import MAX_UPLOAD_BYTES, FilesInvalidError, Store, UploadError
from uh.sync import SyncError, SyncResult, sync
from uh.translations import Place, report
from uh.validation import Error, check_files, period_mismatches

MAX_JSON_BYTES = 1_000_000
UPLOAD_OVERHEAD = 100_000
MAX_MESSAGE = 200
SESSION_SECONDS = 30 * 24 * 3600
LOCAL_IMAGE = re.compile(r'(<img\b[^>]*?\bsrc=")(?![a-z]+:|/)([^"]*)', re.IGNORECASE)
CONFLICT_CODES = {
    "version_conflict",
    "has_incoming_relations",
    "media_conflict",
    "draft_conflict",
    "draft_sent",
    "empty_draft",
    "needs_note",
}


class TranslationOut(BaseModel):
    guid: str
    texts: dict[str, str]


class NoteOut(BaseModel):
    id: str
    guid: str
    type: NoteType
    name: str
    known_for: str
    summary: str
    date_start: str
    date_end: str
    picture: str
    picture_alt: str
    question: str
    answer: str
    text: str
    notes: str
    source_license: str
    tags: list[str]
    translations: dict[Language, TranslationOut]
    version: str


class RelationOut(BaseModel):
    source_id: str
    source_guid: str
    source_title: str
    target_id: str
    target_guid: str
    target_title: str
    description: str
    important: bool
    one_way: bool
    translations: dict[Language, str]


class PlaceOut(BaseModel):
    note_id: str
    guid: str
    title: str
    field: str
    target_id: str | None
    target_guid: str | None
    target_title: str


class TranslationsOut(BaseModel):
    total: int
    missing: list[PlaceOut]
    old: list[PlaceOut]


class TagOut(BaseModel):
    name: str
    description: str
    names: dict[Language, str]


class TagUsageOut(TagOut):
    count: int


class SnapshotOut(BaseModel):
    boot: str
    revision: int
    notes: list[NoteOut]
    relations: list[RelationOut]
    tags: list[TagOut]


class NoteDetailOut(NoteOut):
    outgoing: list[RelationOut]
    incoming: list[RelationOut]


class NoteHit(BaseModel):
    id: str
    guid: str
    type: NoteType
    title: str
    date_start: str
    date_end: str
    shared_tags: int = 0


class CardOut(BaseModel):
    name: str
    question: str
    answer: str


class CardsOut(BaseModel):
    css: str
    cards: list[CardOut]


class MediaOut(BaseModel):
    kind: str
    name: str
    new_name: str
    upload_id: str
    keep_as: str


class ResultOut(BaseModel):
    revision: int
    dry_run: bool
    created: dict[str, str]
    relations: list[RelationOut]
    versions: dict[str, str]
    media: list[MediaOut]
    inverse: Changeset


class ErrorOut(BaseModel):
    op: int | None
    field: str
    code: str
    message: str
    guid: str | None = None


class ErrorsOut(BaseModel):
    errors: list[ErrorOut]


class FreeSlotsOut(BaseModel):
    id: str
    guid: str
    kind: str
    free: int
    extra_relations: int


class LastSyncOut(BaseModel):
    at: str
    ok: bool
    error_count: int
    message: str


class SyncOut(BaseModel):
    errors: list[ErrorOut]


class PeriodTagsOut(BaseModel):
    id: str
    guid: str
    missing: list[str]
    extra: list[str]


class ValidateOut(BaseModel):
    errors: list[ErrorOut]
    free_slots: list[FreeSlotsOut]
    period_tags: list[PeriodTagsOut]


class StatusOut(BaseModel):
    revision: int
    files_valid: bool
    errors: list[ErrorOut]
    last_sync: LastSyncOut | None
    unpublished: int | None = None
    merge_failed: bool = False


class PrivacyOut(BaseModel):
    operator: str
    contact: str
    mail: bool


class SessionOut(BaseModel):
    hosted: bool
    can_edit: bool
    can_publish: bool
    can_login: bool
    user: str | None
    privacy: PrivacyOut | None = None


class FeedbackIn(BaseModel):
    text: Annotated[
        str, StringConstraints(strip_whitespace=True, min_length=1, max_length=MAX_TEXT)
    ]
    note_id: str | None = None
    field: str | None = None
    contact: Annotated[
        str, StringConstraints(strip_whitespace=True, max_length=MAX_CONTACT)
    ] = ""


class FeedbackOut(BaseModel):
    id: int
    at: str
    note_id: str | None
    note_title: str
    note_type: NoteType | None
    field: str | None
    text: str
    contact: str


class ChangeOut(BaseModel):
    key: str
    note_id: str | None
    note_title: str
    note_type: NoteType | None
    field: str
    target_title: str
    old: str
    new: str
    image: str | None
    conflict: str | None
    can_keep: bool


class OutcomeOut(BaseModel):
    accepted: int
    rejected: list[str]
    comment: str


class DraftOut(BaseModel):
    changes: list[ChangeOut]
    sent_at: str | None
    outcome: OutcomeOut | None


class ReviewOut(BaseModel):
    person: int
    login: str
    message: str
    sent_at: str
    version: str
    changes: list[ChangeOut]


class DecisionIn(BaseModel):
    version: str
    accept: list[str]
    comment: Annotated[
        str, StringConstraints(strip_whitespace=True, max_length=MAX_TEXT)
    ] = ""


class DecisionOut(BaseModel):
    accepted: int


class KeysIn(BaseModel):
    keys: list[str]


class PublishIn(BaseModel):
    message: Annotated[
        str, StringConstraints(strip_whitespace=True, max_length=MAX_MESSAGE)
    ] = ""


class QueryIn(BaseModel):
    model_config = ConfigDict(
        json_schema_extra={
            "examples": [
                {"sql": "SELECT guid, name FROM note WHERE type = 'person' LIMIT 5"}
            ]
        }
    )

    sql: str


class QueryOut(BaseModel):
    columns: list[str]
    rows: list[list[Any]]


class UploadOut(BaseModel):
    upload_id: str


class CreateIn(BaseModel):
    model_config = ConfigDict(
        json_schema_extra={
            "examples": [
                {
                    "type": "person",
                    "ref": "new1",
                    "fields": {
                        "name": "Test Person A",
                        "known_for": "An obviously fake example",
                    },
                    "tags": ["UH::Period::19th_Century", "UH::Region::Europe"],
                }
            ]
        }
    )

    type: NoteType
    fields: dict[str, str] = {}
    tags: list[str] = []
    translations: Texts = {}
    ref: str | None = None


class PatchIn(BaseModel):
    model_config = ConfigDict(
        json_schema_extra={
            "examples": [
                {
                    "version": "0123456789abcdef",
                    "fields": {"notes": "A new note"},
                    "translations": {"de": {"notes": "Eine neue Notiz"}},
                }
            ]
        }
    )

    version: str | None = None
    fields: dict[str, str] = {}
    tags: list[str] | None = None
    translations: Texts = {}
    checked: Marks = {}


class RelationIn(BaseModel):
    model_config = ConfigDict(
        json_schema_extra={
            "examples": [
                {
                    "description": "why the target matters to the source",
                    "important": True,
                    "reverse_description": "optional, creates the other direction",
                }
            ]
        }
    )

    description: str
    important: bool | None = None
    one_way: bool | None = None
    reverse_description: str | None = None
    translations: dict[Language, str] = {}
    checked: dict[Language, bool] = {}


FAILED: dict[int | str, dict[str, Any]] = {
    409: {"model": ErrorsOut},
    422: {"model": ErrorsOut},
}


class ApiError(Exception):
    def __init__(self, status: int, code: str, message: str, field: str = "") -> None:
        super().__init__(message)
        self.status, self.code, self.message, self.field = status, code, message, field


type Written = ResultOut | JSONResponse


PRIVATE = {"Cache-Control": "private, no-cache"}


def keys_of(keys: list[str]) -> list[Key]:
    try:
        return [Key.parse(k) for k in keys]
    except ValueError as e:
        raise ApiError(422, "bad_key", str(e), "keys") from e


def iso(seconds: float) -> str:
    return datetime.fromtimestamp(seconds, UTC).isoformat(timespec="seconds")


def commit_message(text: str) -> str:
    """Empty means: the publisher writes one from the names of the notes."""
    line = " ".join(text.split())
    return f"data: {line}" if line else ""


def error_response(
    status: int, code: str, message: str, field: str = ""
) -> JSONResponse:
    return JSONResponse(error_body(code, message, field), status)


def parts_of(note: Note) -> tuple[str, ...]:
    """What a message can be about: a field or another part of the page."""
    picture = () if note.type in ("qa", "cloze") else ("picture",)
    return (*fields_of(note.type), *picture, "tags", "relations")


def title_of(note: Note) -> str:
    return note.name or note.question or note.text


def with_media_urls(html: str) -> str:
    return LOCAL_IMAGE.sub(
        lambda m: f"{m[1]}/media/{quote(unescape(m[2]))}",
        html,
    )


def note_out(ds: Dataset, n: Note) -> NoteOut:
    return NoteOut(
        id=note_id(n.guid),
        guid=n.guid,
        type=n.type,
        name=n.name,
        known_for=n.known_for,
        summary=n.summary,
        date_start=n.date_start,
        date_end=n.date_end,
        picture=n.picture,
        picture_alt=n.picture_alt,
        question=n.question,
        answer=n.answer,
        text=n.text,
        notes=n.notes,
        source_license=n.source_license,
        tags=list(n.tags),
        translations={
            k: TranslationOut(guid=t.guid, texts=t.texts)
            for k in LANGUAGES
            if (t := n.translations.get(k))
        },
        version=ds.version(n.guid),
    )


def relation_out(ds: Dataset, r: Relation) -> RelationOut:
    source, target = ds.note(r.source), ds.note(r.target)
    return RelationOut(
        source_id=note_id(r.source),
        source_guid=r.source,
        source_title=title_of(source) if source else "",
        target_id=note_id(r.target),
        target_guid=r.target,
        target_title=title_of(target) if target else "",
        description=r.description,
        important=r.important,
        one_way=r.one_way,
        translations={k: r.translations[k] for k in LANGUAGES if k in r.translations},
    )


def place_out(ds: Dataset, place: Place) -> PlaceOut:
    note, target = ds.note(place.guid), ds.note(place.target)
    return PlaceOut(
        note_id=note_id(place.guid),
        guid=place.guid,
        title=title_of(note) if note else "",
        field=place.field,
        target_id=note_id(place.target) if target else None,
        target_guid=place.target or None,
        target_title=title_of(target) if target else "",
    )


def error_out(e: Error) -> ErrorOut:
    return ErrorOut(op=None, field=e.field, code=e.code, message=e.message)


def hit_of(n: Note, shared: int = 0) -> NoteHit:
    return NoteHit(
        id=note_id(n.guid),
        guid=n.guid,
        type=n.type,
        title=title_of(n),
        date_start=n.date_start,
        date_end=n.date_end,
        shared_tags=shared,
    )


def has_tag(note: Note, tag: str) -> bool:
    return any(t == tag or t.startswith(tag + "::") for t in note.tags)


def search(
    ds: Dataset, q: str, kind: str | None, tag: str | None, limit: int
) -> list[NoteHit]:
    words = q.lower().split()
    found: list[Note] = []
    for n in ds.notes:
        text = f"{n.name} {n.question} {n.text}".lower()
        if (kind and n.type != kind) or (tag and not has_tag(n, tag)):
            continue
        if all(w in text for w in words):
            found.append(n)
    found.sort(
        key=lambda n: (
            not title_of(n).lower().startswith(words[0] if words else ""),
            title_of(n).lower(),
        )
    )
    return [hit_of(n) for n in found[:limit]]


def years_of(n: Note) -> tuple[int, int] | None:
    try:
        start, end = year_of(n.date_start), year_of(n.date_end)
    except ValueError:
        return None
    if start is None:
        return None
    return start, end if end is not None else start


def candidates(ds: Dataset, note: Note, limit: int = 20) -> list[NoteHit]:
    related = {r.target for r in ds.outgoing(note.guid)}
    span = years_of(note)
    out: list[tuple[int, Note]] = []
    for other in ds.notes:
        if other.guid == note.guid or other.guid in related:
            continue
        if other.type not in ("person", "event"):
            continue
        shared = len(set(note.tags) & set(other.tags))
        if shared == 0:
            continue
        theirs = years_of(other)
        if span and (theirs is None or theirs[0] > span[1] or theirs[1] < span[0]):
            continue
        out.append((shared, other))
    out.sort(key=lambda pair: (-pair[0], title_of(pair[1]).lower()))
    return [hit_of(n, shared) for shared, n in out[:limit]]


def free_slots(ds: Dataset) -> list[FreeSlotsOut]:
    out: list[FreeSlotsOut] = []
    for n in ds.notes:
        for kind in TARGET_KINDS:
            of_kind = [
                r
                for r in ds.outgoing(n.guid)
                if (t := ds.note(r.target)) and t.type == kind
            ]
            used = sum(1 for r in of_kind if r.important)
            extra = len(of_kind) - used
            if used < MAX_IMPORTANT and extra > 0:
                out.append(
                    FreeSlotsOut(
                        id=note_id(n.guid),
                        guid=n.guid,
                        kind=kind,
                        free=MAX_IMPORTANT - used,
                        extra_relations=extra,
                    )
                )
    return out


def shown(value: Any) -> str:
    """The value of a change as plain text, for a comparison."""
    if isinstance(value, list):
        return " ".join(value)
    if not isinstance(value, dict):
        return value or ""
    if "hash" in value:
        return f"Picture: {value['alt']}"
    if "description" in value:
        marks = [m.replace("_", "-") for m in ("important", "one_way") if value[m]]
        texts = [f"{k}: {v}" for k, v in value.get("translations", {}).items()]
        return "\n".join([" · ".join([value["description"], *marks]), *texts])
    hidden = ("type", "relations", "translations")
    return "\n".join(
        f"{name.replace('_', ' ').capitalize()}: {shown(v)}"
        for name, v in value.items()
        if v and name not in hidden
    )


def change_out(
    mine: Dataset, published: Dataset, p: Pending, *, own: bool = True
) -> ChangeOut:
    """`own` is False for an editor, who cannot open the new notes of a draft."""

    def title(guid: str) -> str:
        note = mine.note(guid) or published.note(guid)
        return title_of(note) if note else "a deleted note"

    def text(value: Any) -> str:
        if p.key.field.startswith("checked."):
            return "The translation is still correct" if value else ""
        return shown(value)

    key, change = p.key, p.change
    note = mine.note(key.guid) or published.note(key.guid)
    picture = key.field == PICTURE and change.new
    now = "The note is deleted" if p.blocked else shown(p.current) or "(empty)"
    return ChangeOut(
        key=str(key),
        note_id=note_id(key.guid)
        if (mine if own else published).note(key.guid)
        else None,
        note_title=title(key.guid),
        note_type=note.type if note else None,
        field=key.field.rstrip("."),
        target_title=title(key.target) if key.target else "",
        old=text(change.old),
        new=text(change.new),
        image=f"/api/uploads/{change.new['upload']}" if picture else None,
        conflict=now if p.conflict or p.blocked else None,
        can_keep=not p.blocked,
    )


async def event_stream(
    refresh: Callable[[], int], stopping: threading.Event, poll: float = 0.5
) -> AsyncGenerator[str]:
    last: int | None = None
    while not stopping.is_set():
        revision = await asyncio.to_thread(refresh)
        if revision != last:
            last = revision
            yield f"data: {json.dumps({'revision': last})}\n\n"
        await asyncio.sleep(poll)


def person_of(request: Request) -> Person | None:
    hosting: Hosting | None = request.app.state.hosting
    user = user_of(request.scope)
    if hosting is None or user is None or not hosting.may_suggest(user):
        return None
    return Person(user.id, user.login, user.author, hosting.may_edit(user))


Someone = Annotated[Person | None, Depends(person_of)]


def view_for(request: Request, person: Someone) -> tuple[int, Dataset]:
    store: Store = request.app.state.store
    drafts: Drafts | None = request.app.state.drafts
    return drafts.view(person) if drafts and person else store.view()


View = Annotated[tuple[int, Dataset], Depends(view_for)]


def own_drafts(request: Request, person: Someone) -> tuple[Drafts, Person]:
    drafts: Drafts | None = request.app.state.drafts
    if drafts is None or person is None:
        raise ApiError(404, "not_found", "there are no drafts in the local app")
    return drafts, person


Own = Annotated[tuple[Drafts, Person], Depends(own_drafts)]


def build_api(
    store: Store,
    port: int,
    ui_dir: Path | None = None,
    hosting: Hosting | None = None,
    publisher: Publisher | None = None,
    feedback: Feedback | None = None,
    drafts: Drafts | None = None,
    mailer: Mailer | None = None,
) -> FastAPI:
    if hosting and drafts is None:
        raise ValueError("a public site needs drafts: nobody writes directly")
    boot = uuid.uuid4().hex[:8]
    app = FastAPI(
        title="Ultimate History",
        description="API for the history deck data.",
        docs_url=None if hosting else "/docs",
        redoc_url=None if hosting else "/redoc",
    )
    stopping = app.state.stopping = threading.Event()
    app.state.store, app.state.hosting, app.state.drafts = store, hosting, drafts
    local = {f"http://127.0.0.1:{port}", f"http://localhost:{port}"}
    app.add_middleware(
        SecurityMiddleware,
        origins={hosting.public_url} if hosting else local,
        max_json=MAX_JSON_BYTES,
        max_upload=MAX_UPLOAD_BYTES + UPLOAD_OVERHEAD,
    )
    if hosting:
        app.add_middleware(AccessMiddleware, hosting=hosting)
        app.add_middleware(
            SessionMiddleware,
            secret_key=hosting.session_secret,
            max_age=SESSION_SECONDS,
            https_only=hosting.https,
        )
        if hosting.client_id:
            app.include_router(auth_router(hosting))
    snapshots: dict[str, str] = {}
    history = History(store.repo_dir)

    last_sync: list[LastSyncOut | None] = [None]

    def refresh() -> None:
        store.refresh()

    api = APIRouter(prefix="/api", dependencies=[Depends(refresh)])

    def guid_param(id_: str, ds: Dataset) -> str:
        try:
            guid = guid_of(id_)
        except ValueError:
            guid = ""
        if ds.note(guid) is None:
            raise ApiError(404, "not_found", f"no note with id {id_!r}")
        return guid

    def run(ops: list[dict[str, Any]], person: Person | None) -> Written:
        return finish(Changeset.model_validate({"ops": ops}), person)

    def finish(changeset: Changeset, person: Person | None) -> Written:
        if drafts:
            if person is None:
                raise ApiError(403, "not_an_editor", "sign in to edit")
            return answer(drafts.write(person, changeset), person)
        return answer(store.write(changeset), None)

    def answer(result: Result | Errors, person: Person | None) -> Written:
        if isinstance(result, Errors):
            status = (
                409 if any(e.code in CONFLICT_CODES for e in result.errors) else 422
            )
            return JSONResponse(
                {
                    "errors": [
                        {k: v for k, v in e.__dict__.items() if k != "guid" or v}
                        for e in result.errors
                    ]
                },
                status_code=status,
            )
        revision = drafts.view(person)[0] if drafts and person else store.revision
        return result_out(result, revision)

    def result_out(result: Result, revision: int) -> ResultOut:
        ds = result.dataset
        return ResultOut(
            revision=revision,
            dry_run=result.dry_run,
            created=result.created,
            relations=[relation_out(ds, r) for r in result.relations],
            versions=result.versions,
            media=[MediaOut(**m.__dict__) for m in result.media],
            inverse=result.inverse,
        )

    def names_of_tags() -> dict[str, dict[Language, str]]:
        names: dict[str, dict[Language, str]] = {}
        for language in LANGUAGES:
            for tag, name in tag_names(store.repo_dir, language).items():
                names.setdefault(tag, {})[language] = name
        return names

    @api.get("/snapshot", responses={200: {"model": SnapshotOut}})
    def snapshot(request: Request, person: Someone, view: View) -> Response:
        revision, ds = view
        whose = f"-{person.id}" if person else ""
        etag = f'"{boot}-{revision}{whose}"'
        header = request.headers.get("if-none-match", "")
        offered = [v.strip().removeprefix("W/") for v in header.split(",")]
        if etag in offered or "*" in offered:
            return Response(status_code=304, headers={"ETag": etag})
        body = snapshots.get(etag)
        if body is None:
            names = names_of_tags()
            body = SnapshotOut(
                boot=boot,
                revision=revision,
                notes=[note_out(ds, n) for n in ds.notes],
                relations=[relation_out(ds, r) for r in ds.relations],
                tags=[
                    TagOut(
                        name=t.name,
                        description=t.description,
                        names=names.get(t.name, {}),
                    )
                    for t in ds.tags
                ],
            ).model_dump_json()
            snapshots.clear()
            snapshots[etag] = body
        return Response(
            body,
            media_type="application/json",
            headers={"ETag": etag},
        )

    @api.get("/translations/{language}")
    def translations(language: Language, view: View) -> TranslationsOut:
        ds = view[1]
        found = report(ds, language, history.committed(language))
        return TranslationsOut(
            total=found.total,
            missing=[place_out(ds, p) for p in found.missing],
            old=[place_out(ds, p) for p in found.old],
        )

    @api.get("/notes")
    def find_notes(
        view: View,
        q: str = "",
        type: str | None = None,
        tag: str | None = None,
        limit: Annotated[int, Query(ge=1, le=200)] = 50,
    ) -> list[NoteHit]:
        return search(view[1], q, type, tag, limit)

    @api.get("/notes/{id}", responses={404: {"model": ErrorsOut}})
    def get_note(id: str, view: View) -> NoteDetailOut:
        ds = view[1]
        guid = guid_param(id, ds)
        note = ds.note(guid)
        assert note is not None
        return NoteDetailOut(
            **note_out(ds, note).model_dump(),
            outgoing=[relation_out(ds, r) for r in ds.outgoing(guid)],
            incoming=[relation_out(ds, r) for r in ds.relations if r.target == guid],
        )

    @api.get(
        "/notes/{id}/cards",
        responses={404: {"model": ErrorsOut}, 409: {"model": ErrorsOut}},
    )
    def get_cards(id: str, view: View, language: Language | None = None) -> CardsOut:
        ds = localize(view[1], language)
        guid = guid_param(id, ds)
        note = ds.note(guid)
        assert note is not None
        try:
            model = read_note_model(store.repo_dir, note.type)
            if language:
                wording = read_wording(store.repo_dir, language)
                model = wording.note_model(model)
                note = replace(note, tags=tuple(map(wording.tag, note.tags)))
            cards = cards_of(note, ds, model, language)
        except (ValueError, OSError) as e:
            message = f"the Anki templates cannot be used: {e}"
            raise ApiError(409, "bad_template", message) from e
        return CardsOut(
            css=model.css,
            cards=[
                CardOut(
                    name=c.name,
                    question=with_media_urls(c.question),
                    answer=with_media_urls(c.answer),
                )
                for c in cards
            ],
        )

    @api.get("/notes/{id}/candidates")
    def get_candidates(id: str, view: View) -> list[NoteHit]:
        ds = view[1]
        note = ds.note(guid_param(id, ds))
        assert note is not None
        return candidates(ds, note)

    @api.post("/notes", response_model=ResultOut, responses=FAILED)
    def create_note(body: CreateIn, person: Someone) -> Written:
        return run([{"op": "create_note", **body.model_dump()}], person)

    @api.patch("/notes/{id}", response_model=ResultOut, responses=FAILED)
    def patch_note(id: str, body: PatchIn, person: Someone, view: View) -> Written:
        guid = guid_param(id, view[1])
        op = {"op": "update_note", "note": {"guid": guid}, **body.model_dump()}
        return run([op], person)

    @api.delete("/notes/{id}", response_model=ResultOut, responses=FAILED)
    def delete_note(
        id: str,
        person: Someone,
        view: View,
        version: str | None = None,
        force: bool = False,
    ) -> Written:
        guid = guid_param(id, view[1])
        return run(
            [
                {
                    "op": "delete_note",
                    "note": {"guid": guid},
                    "version": version,
                    "force": force,
                }
            ],
            person,
        )

    @api.put(
        "/notes/{id}/relations/{target_id}", response_model=ResultOut, responses=FAILED
    )
    def put_relation(
        id: str, target_id: str, body: RelationIn, person: Someone, view: View
    ) -> Written:
        source, target = guid_param(id, view[1]), guid_param(target_id, view[1])
        return run(
            [
                {
                    "op": "set_relation",
                    "source": {"guid": source},
                    "target": {"guid": target},
                    **body.model_dump(),
                }
            ],
            person,
        )

    @api.delete(
        "/notes/{id}/relations/{target_id}", response_model=ResultOut, responses=FAILED
    )
    def delete_relation(
        id: str, target_id: str, person: Someone, view: View
    ) -> Written:
        source, target = guid_param(id, view[1]), guid_param(target_id, view[1])
        return run(
            [
                {
                    "op": "delete_relation",
                    "source": {"guid": source},
                    "target": {"guid": target},
                }
            ],
            person,
        )

    @api.post("/changesets", response_model=ResultOut, responses=FAILED)
    def post_changeset(changeset: Changeset, person: Someone) -> Written:
        return finish(changeset, person)

    def save_upload(file: UploadFile, person: Person | None) -> str:
        data = file.file.read(MAX_UPLOAD_BYTES + 1)
        if drafts and person:
            drafts.check_space(person, len(data))
        try:
            return store.save_upload(file.filename or "", data)
        except UploadError as e:
            status = 413 if e.code == "too_large" else 422
            raise ApiError(status, e.code, str(e), "file") from e

    @api.post("/uploads")
    def post_upload(file: UploadFile, person: Someone) -> UploadOut:
        return UploadOut(upload_id=save_upload(file, person))

    @api.post("/notes/{id}/picture", response_model=ResultOut, responses=FAILED)
    def post_picture(
        id: str,
        file: UploadFile,
        person: Someone,
        view: View,
        alt: Annotated[str, Form()] = "",
    ) -> Written:
        guid = guid_param(id, view[1])
        upload_id = save_upload(file, person)
        return run(
            [
                {
                    "op": "set_picture",
                    "note": {"guid": guid},
                    "upload_id": upload_id,
                    "alt": alt,
                }
            ],
            person,
        )

    @api.delete("/notes/{id}/picture", response_model=ResultOut, responses=FAILED)
    def delete_picture(id: str, person: Someone, view: View) -> Written:
        return run(
            [{"op": "remove_picture", "note": {"guid": guid_param(id, view[1])}}],
            person,
        )

    @api.get("/validate")
    def validate_all(view: View) -> ValidateOut:
        errors = check_files(store.read_files(), store.media_files())
        return ValidateOut(
            errors=[error_out(e) for e in errors],
            free_slots=free_slots(view[1]),
            period_tags=[
                PeriodTagsOut(
                    id=note_id(m.guid),
                    guid=m.guid,
                    missing=list(m.missing),
                    extra=list(m.extra),
                )
                for m in period_mismatches(view[1])
            ],
        )

    @api.post("/sync")
    def post_sync() -> SyncOut:
        return sync_out(sync)

    def sync_out(action: Callable[[Store], SyncResult]) -> SyncOut:
        now = datetime.now(UTC).isoformat(timespec="seconds")
        try:
            result = action(store)
        except SyncError as e:
            last_sync[0] = LastSyncOut(at=now, ok=False, error_count=0, message=str(e))
            raise ApiError(500, "sync_failed", str(e)) from e
        count = len(result.errors)
        last_sync[0] = LastSyncOut(
            at=now, ok=count == 0, error_count=count, message=f"{count} errors"
        )
        return SyncOut(errors=[error_out(e) for e in result.errors])

    @api.get("/tags")
    def tags(view: View) -> list[TagUsageOut]:
        ds = view[1]
        names = names_of_tags()
        return [
            TagUsageOut(
                name=t.name,
                description=t.description,
                names=names.get(t.name, {}),
                count=sum(1 for n in ds.notes if t.name in n.tags),
            )
            for t in ds.tags
        ]

    @api.post("/query", responses=FAILED)
    def query(body: QueryIn) -> QueryOut:
        try:
            result = store.index.query(body.sql)
        except QueryError as e:
            raise ApiError(422, "query_error", str(e), "sql") from e
        rows = [
            [v.hex() if isinstance(v, bytes) else v for v in r] for r in result.rows
        ]
        return QueryOut(columns=result.columns, rows=rows)

    @api.get("/status")
    def status(view: View) -> StatusOut:
        return StatusOut(
            revision=view[0],
            files_valid=not store.file_errors,
            errors=[error_out(e) for e in store.file_errors],
            last_sync=last_sync[0],
            unpublished=publisher.unpublished if publisher else None,
            merge_failed=publisher.merge_failed if publisher else False,
        )

    @api.get("/session")
    def session(request: Request) -> SessionOut:
        if hosting is None:
            return SessionOut(
                hosted=False,
                can_edit=True,
                can_publish=True,
                can_login=False,
                user=None,
            )
        user = user_of(request.scope)
        return SessionOut(
            hosted=True,
            can_edit=hosting.may_suggest(user),
            can_publish=hosting.may_edit(user),
            can_login=hosting.client_id != "",
            user=user.login if user else None,
            privacy=PrivacyOut(
                operator=hosting.operator,
                contact=hosting.contact,
                mail=mailer is not None,
            )
            if hosting.operator
            else None,
        )

    def open_feedback() -> Feedback:
        if feedback is None:
            raise ApiError(404, "not_found", "feedback is off")
        return feedback

    @api.post("/feedback", status_code=204, responses=FAILED)
    def post_feedback(body: FeedbackIn, request: Request, view: View) -> None:
        guid = guid_param(body.note_id, view[1]) if body.note_id else ""
        note = view[1].note(guid)
        if body.field and (note is None or body.field not in parts_of(note)):
            raise ApiError(422, "unknown_field", f"no field {body.field!r}", "field")
        peer = request.client.host if request.client else ""
        address = request.headers.get("x-forwarded-for", peer).split(",")[-1].strip()
        try:
            open_feedback().add(
                address, guid, body.text, body.field or "", body.contact
            )
        except TooManyError as e:
            raise ApiError(429, "too_many", str(e)) from e
        if mailer and hosting:
            title = title_of(note) if note else ""
            lines = [
                body.text,
                "",
                f"Note: {title}" if note else "",
                f"Field: {body.field.replace('_', ' ')}" if body.field else "",
                f"Contact: {body.contact}" if body.contact else "",
                f"{hosting.public_url}/#/note/{note_id(guid)}"
                if note
                else hosting.public_url,
            ]
            subject = f"Feedback: {title}" if note else "Feedback"
            mailer.notify(subject, "\n".join(lines), body.contact)

    @api.get("/feedback")
    def get_feedback() -> list[FeedbackOut]:
        ds = store.dataset
        return [
            FeedbackOut(
                id=m.id,
                at=m.at,
                note_id=note_id(m.note) if note else None,
                note_title=title_of(note) if note else "",
                note_type=note.type if note else None,
                field=m.field or None,
                text=m.text,
                contact=m.contact,
            )
            for m in open_feedback().messages()
            for note in [ds.note(m.note)]
        ]

    @api.delete("/feedback/{message}", status_code=204, responses=FAILED)
    def delete_feedback(message: int) -> None:
        if not open_feedback().close(message):
            raise ApiError(404, "not_found", "this message is closed already")

    @api.get("/draft")
    def get_draft(own: Own, view: View) -> DraftOut:
        draft, pending = own[0].draft(own[1])
        published = store.dataset
        return DraftOut(
            changes=[change_out(view[1], published, p) for p in pending],
            sent_at=iso(draft.sent_at) if draft.sent_at else None,
            outcome=OutcomeOut(**draft.outcome.__dict__) if draft.outcome else None,
        )

    @api.post("/draft/discard", status_code=204, responses=FAILED)
    def discard_changes(body: KeysIn, own: Own) -> None:
        own[0].discard(own[1], keys_of(body.keys))

    @api.post("/draft/keep", status_code=204, responses=FAILED)
    def keep_changes(body: KeysIn, own: Own) -> None:
        own[0].keep(own[1], keys_of(body.keys))

    @api.post("/draft/publish", response_model=ResultOut, responses=FAILED)
    def publish_draft(body: PublishIn, own: Own) -> Written:
        return answer(own[0].publish(own[1], commit_message(body.message)), own[1])

    @api.post("/draft/send", status_code=204, responses=FAILED)
    def send_draft(body: PublishIn, own: Own) -> None:
        own[0].send(own[1], commit_message(body.message))
        if mailer and hosting:
            text = f"{body.message}\n\nReview it: {hosting.public_url}"
            mailer.notify(f"Suggestion of {own[1].login}", text)

    @api.post("/draft/take-back", status_code=204, responses=FAILED)
    def take_back_draft(own: Own) -> None:
        own[0].take_back(own[1])

    @api.post("/draft/dismiss", status_code=204, responses=FAILED)
    def dismiss_outcome(own: Own) -> None:
        own[0].dismiss(own[1])

    @api.get("/reviews")
    def get_reviews(own: Own) -> list[ReviewOut]:
        published = store.dataset
        return [
            ReviewOut(
                person=r.person.id,
                login=r.person.login,
                message=r.draft.message.removeprefix("data: "),
                sent_at=iso(r.draft.sent_at or 0),
                version=r.version,
                changes=[
                    change_out(r.dataset, published, p, own=False) for p in r.pending
                ],
            )
            for r in own[0].reviews()
        ]

    @api.post("/reviews/{person}", responses=FAILED)
    def decide_review(person: int, body: DecisionIn, own: Own) -> DecisionOut:
        accept, editor = keys_of(body.accept), own[1].login
        trailer = f"Reviewed-by: {editor}"
        count = own[0].decide(person, body.version, accept, body.comment, trailer)
        return DecisionOut(accepted=count)

    @api.get("/uploads/{file}")
    def get_upload(file: str) -> FileResponse:
        path = drafts.upload_path(file) if drafts else None
        if path is None:
            raise ApiError(404, "not_found", f"no upload {file!r}")
        return FileResponse(path, headers=PRIVATE)

    @api.get("/events")
    def events(person: Someone) -> StreamingResponse:
        def look() -> int:
            store.refresh()
            return drafts.view(person)[0] if drafts and person else store.revision

        return StreamingResponse(
            event_stream(look, stopping),
            media_type="text/event-stream",
            headers={"Cache-Control": "no-cache"},
        )

    app.include_router(api)

    @app.get("/media/{file}")
    def media(file: str, person: Someone) -> FileResponse:
        mine = drafts.picture(person, file) if drafts and person else None
        if mine and mine.is_file():
            return FileResponse(mine, headers=PRIVATE)
        path = store.media_dir / file
        inside = path.resolve().is_relative_to(store.media_dir.resolve())
        if (
            Path(file).name != file
            or file.startswith(".")
            or not inside
            or not path.is_file()
        ):
            raise ApiError(404, "not_found", f"no media file {file!r}")
        return FileResponse(path)

    @app.exception_handler(ApiError)
    async def api_error(_: Request, e: ApiError) -> JSONResponse:
        return error_response(e.status, e.code, e.message, e.field)

    @app.exception_handler(DraftError)
    async def draft_error(_: Request, e: DraftError) -> JSONResponse:
        status = 409 if e.code in CONFLICT_CODES else 422
        return error_response(status, e.code, str(e))

    @app.exception_handler(FilesInvalidError)
    async def files_invalid(_: Request, e: FilesInvalidError) -> JSONResponse:
        detail = "; ".join(f"{x.field}: {x.message}" for x in e.errors[:5])
        return error_response(409, "files_invalid", f"data files are invalid: {detail}")

    @app.exception_handler(RequestValidationError)
    async def invalid_request(_: Request, e: RequestValidationError) -> JSONResponse:
        errors = [
            {
                "op": None,
                "field": ".".join(str(p) for p in err["loc"]),
                "code": "invalid_request",
                "message": err["msg"],
            }
            for err in e.errors()
        ]
        return JSONResponse({"errors": errors}, status_code=422)

    @app.exception_handler(Exception)
    async def unexpected(_: Request, e: Exception) -> JSONResponse:
        return error_response(500, "internal_error", f"unexpected {type(e).__name__}")

    @app.exception_handler(StarletteHTTPException)
    async def http_error(_: Request, e: StarletteHTTPException) -> JSONResponse:
        code = {404: "not_found", 405: "method_not_allowed"}.get(
            e.status_code, "http_error"
        )
        return error_response(e.status_code, code, str(e.detail))

    if ui_dir is not None and ui_dir.is_dir():
        app.mount("/", StaticFiles(directory=ui_dir, html=True))
    return app
