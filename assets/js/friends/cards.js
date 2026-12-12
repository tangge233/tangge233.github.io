import { createElement } from "./dom.js";

const FALLBACK_AVATAR = "/favicon.ico";

export function createFriendCard(friend) {
  const card = createElement("a", "friend-card");
  card.href = friend.url;
  card.target = "_blank";
  card.rel = "noopener";

  const avatar = createElement("img", "friend-card__avatar");
  avatar.alt = "";
  avatar.width = 36;
  avatar.height = 36;
  avatar.loading = "lazy";
  avatar.decoding = "async";
  avatar.addEventListener("error", () => {
    avatar.src = FALLBACK_AVATAR;
  }, { once: true });
  avatar.src = friend.avatar;

  const body = createElement("span", "friend-card__body");
  body.append(
    createElement("span", "friend-card__name", friend.name),
    createElement("span", "friend-card__word", friend.word)
  );

  const host = createElement("span", "friend-card__host", friend.host);
  const arrow = createElement("span", "friend-card__arrow", "↗");
  arrow.setAttribute("aria-hidden", "true");

  const link = createElement("span", "friend-card__link");
  link.append(host, arrow);

  card.append(avatar, body, link);
  return card;
}

export function renderCardGrid(container, friends) {
  const fragment = document.createDocumentFragment();
  for (const friend of friends) {
    fragment.appendChild(createFriendCard(friend));
  }
  container.replaceChildren(fragment);
}
