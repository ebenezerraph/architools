export async function onRequest(context) {
  const url = new URL(context.request.url);

  if (url.hostname === "archi-tools.pages.dev") {
    url.hostname = "architools.co";
    return Response.redirect(url.toString(), 301);
  }

  return context.next();
}
