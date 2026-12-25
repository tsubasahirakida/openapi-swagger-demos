import "@typespec/http";
import "@typespec/openapi";

using Http;
using OpenAPI;

@service(#{ title: "勉強会の予約 API" })
@info(#{ version: "1.0.0", license: #{ name: "MIT", identifier: "MIT" } })
@server("/")
@useAuth(BearerAuth)
namespace StudyApi;

model Event {
  @visibility(Lifecycle.Read)
  @pattern("^evt_[0-9]+$")
  id: string;

  @minLength(1)
  @maxLength(100)
  title: string;

  @minValue(1)
  @maxValue(1000)
  capacity: int32;

  @visibility(Lifecycle.Read)
  @minValue(0)
  reservedCount: int32;

  startsAt: utcDateTime;
}

// 本文の形
model Problem {
  type: string;
  title: string;
  status: int32;
  detail?: string;
}

// そのほかのエラー（default の応答）
@error
model UnexpectedError {
  @header contentType: "application/problem+json";
  @body body: Problem;
}

model NotFound {
  @statusCode _: 404;
  @header contentType: "application/problem+json";
  @body body: Problem;
}

@route("/events")
interface Events {
  @summary("勉強会の一覧を取得する")
  @get
  @operationId("listEvents")
  @useAuth(NoAuth)
  list(@query limit?: int32 = 20): Event[] | UnexpectedError;

  @summary("勉強会を作成する")
  @post
  @operationId("createEvent")
  create(@body body: Create<Event>): {
    @statusCode _: 201;
    @body body: Event;
  } | UnexpectedError;

  @summary("勉強会を1件取得する")
  @get
  @operationId("getEvent")
  @useAuth(NoAuth)
  read(@path eventId: string): Event | NotFound | UnexpectedError;
}
