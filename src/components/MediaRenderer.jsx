import Mp4Media from "./Mp4Media";
import { originalStorageImageUrl } from '../utils/originalStorageImageUrl';
import { rememberLoadedImage } from "../utils/recentLoadedImages";
// src/components/MediaRenderer.js
import React, {
  useEffect,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";

const DEFAULT_IMAGE = "/default-thumb.png";

const IMAGE_EXTENSIONS = [
  "jpeg",
  "jpg",
  "gif",
  "png",
  "webp",
  "bmp",
  "avif",
  "svg",
];

const VIDEO_EXTENSIONS = [
  "mp4",
  "webm",
  "ogg",
  "mov",
  "m4v",
];

/**
 * YouTube URL에서 영상 ID를 추출합니다.
 */
export function getYoutubeId(url) {
  if (!url || typeof url !== "string") {
    return null;
  }

  const trimmedUrl = url.trim();

  const patterns = [
    /youtu\.be\/([^/?&#]+)/i,
    /youtube\.com\/watch\?(?:.*&)?v=([^&#]+)/i,
    /youtube\.com\/embed\/([^/?&#]+)/i,
    /youtube\.com\/shorts\/([^/?&#]+)/i,
    /youtube\.com\/live\/([^/?&#]+)/i,
  ];

  for (const pattern of patterns) {
    const match = trimmedUrl.match(pattern);

    if (match?.[1]) {
      return match[1];
    }
  }

  return null;
}

// 구간을 지정한 영상에서만 시작·종료 초를 전달한다. end는 영상 시작 기준이다.
function youtubeClipParams(url) {
  try {
    const params = new URL(url).searchParams;
    const start = params.get("start");
    const end = params.get("end");
    if (!start || !end || !/^\d+$/.test(start) || !/^\d+$/.test(end)) return "";
    const from = Number(start);
    const to = Number(end);
    if (!Number.isSafeInteger(from) || !Number.isSafeInteger(to) || to <= from) return "";
    return (from > 0 ? "&start=" + from : "") + "&end=" + to;
  } catch {
    return "";
  }
}

/**
 * URL에서 쿼리스트링과 해시를 제거합니다.
 */
function getCleanUrl(url) {
  if (!url || typeof url !== "string") {
    return "";
  }

  return url
    .trim()
    .split("?")[0]
    .split("#")[0];
}

/**
 * 파일 확장자를 반환합니다.
 */
function getFileExtension(url) {
  const cleanUrl = getCleanUrl(url);

  if (!cleanUrl) {
    return "";
  }

  const filename =
    cleanUrl.split("/").pop();

  if (
    !filename ||
    !filename.includes(".")
  ) {
    return "";
  }

  return (
    filename
      .split(".")
      .pop()
      ?.toLowerCase() || ""
  );
}

function isImageFile(url) {
  return IMAGE_EXTENSIONS.includes(
    getFileExtension(url)
  );
}

function isVideoFile(url) {
  return VIDEO_EXTENSIONS.includes(
    getFileExtension(url)
  );
}

/**
 * onPlay 콜백을 안전하게 실행합니다.
 */
function callOnPlay(onPlay) {
  if (typeof onPlay !== "function") {
    return;
  }

  try {
    onPlay();
  } catch (error) {
    console.error(
      "MediaRenderer onPlay error:",
      error
    );
  }
}

/**
 * YouTube iframe에
 * playVideo / pauseVideo 명령을 보냅니다.
 */
function sendYoutubeCommand(
  iframe,
  command
) {
  if (!iframe?.contentWindow) {
    return;
  }

  try {
    iframe.contentWindow.postMessage(
      JSON.stringify({
        event: "command",
        func: command,
        args: [],
      }),
      "https://www.youtube.com"
    );
  } catch (error) {
    console.error(
      "YouTube command error:",
      error
    );
  }
}

function MediaFallback({alt,style={}}) {
  const {t}=useTranslation();
  const name=alt||t("default_thumbnail","Default thumbnail");
  return <div className="media-name-fallback" role="img" aria-label={name} style={{
    width:"100%",height:"100%",...style,background:"#08090b",color:"#fff",
    display:"flex",alignItems:"center",justifyContent:"center",textAlign:"center",
    padding:12,boxSizing:"border-box",overflow:"hidden",fontFamily:"inherit",fontWeight:750,
    lineHeight:1.45,fontSize:"clamp(12px,2.2vw,28px)",overflowWrap:"anywhere"
  }}><span>{name}</span></div>;
}

function PlayOverlay() {
  return (
    <div
      aria-hidden="true"
      style={{
        position: "absolute",
        inset: 0,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background:
          "rgba(0, 0, 0, 0.21)",
        pointerEvents: "none",
      }}
    >
      <svg
        width="46"
        height="46"
        viewBox="0 0 48 48"
        focusable="false"
        aria-hidden="true"
      >
        <circle
          cx="24"
          cy="24"
          r="22"
          fill="#000"
          opacity="0.27"
        />

        <polygon
          points="19,15 36,24 19,33"
          fill="#fff"
        />
      </svg>
    </div>
  );
}

function MediaRenderer({
  url: inputUrl,
  alt = "",
  playable = false,
  mediaType = "",
  autoPlayVideo = false,
  style = {},
  onPlay,
  active = true,
  loading = "lazy",
  fetchPriority,
  decoding = "async",
  deferUntilVisible = false,
  viewportMargin = "240px",
  previewCrop = false,
}) {
  const url = originalStorageImageUrl(inputUrl);
  const { t } = useTranslation();

  const imageRetryTimer = useRef(null);

  function clearImageRetry() {
    if (imageRetryTimer.current !== null) {
      clearTimeout(imageRetryTimer.current);
      imageRetryTimer.current = null;
    }
  }

  function handlePreviewImageLoad(event) {
    clearImageRetry();
    if (event.currentTarget.naturalWidth > 0) rememberLoadedImage(event.currentTarget.currentSrc || event.currentTarget.src);
    if (!previewCrop) return;
    const image = event.currentTarget;
    image.style.objectPosition = image.naturalHeight > image.naturalWidth
      ? "50% 0%" : "center";
  }

  const youtubeRef = useRef(null);
  const visibilityRef = useRef(null);

  const [
    shouldRender,
    setShouldRender,
  ] = useState(!deferUntilVisible);

  const [
    mediaError,
    setMediaError,
  ] = useState(false);

  const [
  imageRetry,
  setImageRetry,
] = useState(0);

  const [
    youtubeStarted,
    setYoutubeStarted,
  ] = useState(false);

  const [
    videoPlaying,
    setVideoPlaying,
  ] = useState(false);

  const safeUrl =
    typeof url === "string"
      ? url.trim()
      : "";

  useEffect(() => {
    if (!deferUntilVisible) {
      setShouldRender(true);
      return undefined;
    }

    // Keep visible media mounted when an asynchronously loaded thumbnail URL changes.
    if (shouldRender) return undefined;

    const node =
      visibilityRef.current;

    if (!node) {
      return undefined;
    }

    if (
      typeof window ===
        "undefined" ||
      !("IntersectionObserver" in window)
    ) {
      setShouldRender(true);
      return undefined;
    }

    const observer =
      new IntersectionObserver(
        (entries) => {
          if (
            entries.some(
              (entry) =>
                entry.isIntersecting ||
                entry.intersectionRatio > 0
            )
          ) {
            setShouldRender(true);
            observer.disconnect();
          }
        },
        {
          root: null,
          rootMargin:
            viewportMargin,
          threshold: 0.01,
        }
      );

    observer.observe(node);

    return () => {
      observer.disconnect();
    };
  }, [
    deferUntilVisible,
    viewportMargin,
    shouldRender,
  ]);

  const youtubeId =
    getYoutubeId(safeUrl);

  const videoFile =
    isVideoFile(safeUrl) || mediaType === "video/mp4" || /^data:video\/mp4[;,]/i.test(safeUrl);

  const imageFile =
    isImageFile(safeUrl);

  /**
   * 후보 URL이 바뀌면 상태 초기화
   */
useEffect(() => {
  clearImageRetry();
  setMediaError(false);
  setImageRetry(0);
  setYoutubeStarted(false);
  setVideoPlaying(false);
  return clearImageRetry;
}, [safeUrl]);

  /**
   * YouTube는 iframe을 없애지 않습니다.
   *
   * 다른 후보가 선택되면 pauseVideo,
   * 다시 이 후보가 활성화되면 playVideo.
   *
   * 따라서 기존 재생 위치가 유지됩니다.
   */
  useEffect(() => {
    if (
      !youtubeId ||
      !youtubeStarted
    ) {
      return;
    }

    if (active) {
      sendYoutubeCommand(
        youtubeRef.current,
        "playVideo"
      );
    } else {
      sendYoutubeCommand(
        youtubeRef.current,
        "pauseVideo"
      );
    }
  }, [
    active,
    youtubeId,
    youtubeStarted,
  ]);

  if (
    deferUntilVisible &&
    !shouldRender
  ) {
    return (
      <div
        ref={visibilityRef}
        aria-hidden="true"
        style={{
          width: "100%",
          height: "100%",
          background: "#ffffff",
          display: "block",
          ...style,
        }}
      />
    );
  }

  const handleMediaError = () => {
    setMediaError(true);
  };
const handleImageError = () => {
  // Duplicate errors must not schedule multiple retries for the same image.
  if (imageRetryTimer.current !== null) return;
  if (imageRetry < 2) {
    imageRetryTimer.current = setTimeout(() => {
      imageRetryTimer.current = null;
      setImageRetry((prev) => prev + 1);
    }, 500 + imageRetry * 500);
    return;
  }
  setMediaError(true);
};

  /**
   * 1. 빈 URL
   */
  if (!safeUrl) {
    return (
      <MediaFallback
        alt={alt}
        style={style}
      />
    );
  }

  /**
   * 2. YouTube
   */
  if (youtubeId) {
    const youtubeThumbnail =
      `https://img.youtube.com/vi/` +
      `${youtubeId}/mqdefault.jpg`;

    /**
     * playable=false에서는
     * 기존처럼 썸네일만 표시
     */
    if (!playable) {
      if (mediaError) {
        return (
          <MediaFallback
            alt={alt}
            style={style}
          />
        );
      }

      return (
        <img onLoad={handlePreviewImageLoad}
          src={youtubeThumbnail}
          alt={
            alt ||
            t(
              "youtube_thumbnail",
              "YouTube thumbnail"
            )
          }
          style={{
            width: "100%",
            height: "100%",
            objectFit: "cover",
            background: "#ffffff",
            display: "block",
            ...style,
          }}
          draggable={false}
          loading={loading}
          fetchpriority={fetchPriority}
          decoding={decoding}
          referrerPolicy="no-referrer"
          onError={
            handleMediaError
          }
        />
      );
    }

    /**
     * 아직 한 번도 재생하지 않은 상태
     */
    if (!youtubeStarted) {
      return (
        <div
          style={{
            width: "100%",
            height: "100%",
            position: "relative",
            overflow: "hidden",
            background: "#ffffff",
            cursor: "pointer",
            ...style,
          }}
          role="button"
          tabIndex={0}
          aria-label={
            alt ||
            t(
              "play_youtube",
              "Play YouTube video"
            )
          }
          onClick={() => {
            callOnPlay(onPlay);
            setYoutubeStarted(true);
          }}
          onKeyDown={(event) => {
            if (
              event.key === "Enter" ||
              event.key === " "
            ) {
              event.preventDefault();

              callOnPlay(onPlay);
              setYoutubeStarted(true);
            }
          }}
        >
          {!mediaError ? (
            <img onLoad={handlePreviewImageLoad}
              src={youtubeThumbnail}
              alt={
                alt ||
                t(
                  "youtube_thumbnail",
                  "YouTube thumbnail"
                )
              }
              style={{
                width: "100%",
                height: "100%",
                objectFit: "cover",
                border: 0,
                display: "block",
              }}
              draggable={false}
              loading={loading}
              fetchpriority={fetchPriority}
              decoding={decoding}
              referrerPolicy="no-referrer"
              onError={
                handleMediaError
              }
            />
          ) : (
            <MediaFallback
              alt={alt}
            />
          )}

          <PlayOverlay />
        </div>
      );
    }

    /**
     * 한 번 시작된 YouTube iframe은
     * 제거하지 않고 계속 유지합니다.
     */
    return (
      <div
        style={{
          width: "100%",
          height: "100%",
          position: "relative",
          overflow: "hidden",
          background: "#ffffff",
          ...style,
        }}
      >
        <iframe
          ref={youtubeRef}
          width="100%"
          height="100%"
          src={
            `https://www.youtube.com/embed/` +
            `${youtubeId}` +
            `?autoplay=1` +
            `&mute=0` +
            `&rel=0` +
            `&enablejsapi=1` +
            `&playsinline=1` +
            youtubeClipParams(safeUrl)
          }
          title={
            alt ||
            t(
              "youtube_player",
              "YouTube player"
            )
          }
          frameBorder="0"
          allow={
            "accelerometer; autoplay; " +
            "encrypted-media; gyroscope; " +
            "picture-in-picture"
          }
          allowFullScreen
          loading={loading}
          referrerPolicy={
            "strict-origin-when-cross-origin"
          }
          style={{
            border: "none",
            width: "100%",
            height: "100%",
            display: "block",
            pointerEvents:
              active
                ? "auto"
                : "none",
          }}
        />

        {/*
          상대 영상이 재생 중인 경우.

          이 iframe은 일시정지 상태로 유지되고,
          이 영역을 클릭하면 다시 이 후보를
          activeMediaId로 변경합니다.
        */}
        {!active && (
          <button
            type="button"
            aria-label={
              alt ||
              t(
                "play_youtube",
                "Play YouTube video"
              )
            }
            onClick={() => {
              callOnPlay(onPlay);
            }}
            style={{
              position: "absolute",
              inset: 0,
              width: "100%",
              height: "100%",
              border: "none",
              padding: 0,
              margin: 0,
              background:
                "rgba(0, 0, 0, 0.18)",
              cursor: "pointer",
              zIndex: 5,
            }}
          >
            <PlayOverlay />
          </button>
        )}
      </div>
    );
  }

  /**
   * 3. 일반 동영상
   * 기존 로직 유지
   */
  if (videoFile) {
    if (!mediaError && (getFileExtension(safeUrl) === "mp4" || mediaType === "video/mp4" || /^data:video\/mp4[;,]/i.test(safeUrl))) {
      return <Mp4Media src={safeUrl} alt={alt} autoPlay={playable || autoPlayVideo} active={active} style={style} onError={handleMediaError} />;
    }
    if (mediaError) {
      return (
        <MediaFallback
          alt={alt}
          style={style}
        />
      );
    }

    if (!playable) {
      return (
        <MediaFallback
          alt={alt}
          style={style}
        />
      );
    }

    if (!videoPlaying) {
      return (
        <div
          style={{
            width: "100%",
            height: "100%",
            position: "relative",
            overflow: "hidden",
            background: "#ffffff",
            cursor: "pointer",
            ...style,
          }}
          role="button"
          tabIndex={0}
          aria-label={
            alt ||
            t(
              "play_video",
              "Play video"
            )
          }
          onClick={() => {
            setVideoPlaying(true);
            callOnPlay(onPlay);
          }}
          onKeyDown={(event) => {
            if (
              event.key === "Enter" ||
              event.key === " "
            ) {
              event.preventDefault();

              setVideoPlaying(true);
              callOnPlay(onPlay);
            }
          }}
        >
          <MediaFallback
            alt={alt}
          />

          <PlayOverlay />
        </div>
      );
    }

    return (
      <video
        src={safeUrl}
        aria-label={
          alt ||
          t(
            "video_player",
            "Video player"
          )
        }
        style={{
          width: "100%",
          height: "100%",
          objectFit: "cover",
          display: "block",
          background: "#ffffff",
          ...style,
        }}
        muted
        loop
        autoPlay
        playsInline
        controls={false}
        preload="metadata"
        poster={DEFAULT_IMAGE}
        onError={
          handleMediaError
        }
      >
        {t(
          "video_not_supported",
          "Your browser does not support video."
        )}
      </video>
    );
  }

  /**
   * 4. 이미지
   */
  if (imageFile) {
    if (mediaError) {
      return (
        <MediaFallback
          alt={alt}
          style={style}
        />
      );
    }

    return (
<img onLoad={handlePreviewImageLoad}
  key={`${safeUrl}-${imageRetry}`}
  src={safeUrl}
        alt={alt}
        style={{
          width: "100%",
          height: "100%",
          objectFit: "cover",
          background: "#ffffff",
          display: "block",
          ...style,
        }}
        draggable={false}
        loading={loading}
        fetchpriority={fetchPriority}
        decoding={decoding}
onError={
  handleImageError
}
      />
    );
  }

  /**
   * 5. 확장자를 확인할 수 없는 URL
   */
  if (mediaError) {
    return (
      <MediaFallback
        alt={alt}
        style={style}
      />
    );
  }

  return (
<img onLoad={handlePreviewImageLoad}
  key={`${safeUrl}-${imageRetry}`}
  src={safeUrl}
      alt={alt}
      style={{
        width: "100%",
        height: "100%",
        objectFit: "cover",
        background: "#ffffff",
        display: "block",
        ...style,
      }}
      draggable={false}
  loading={loading}
  fetchpriority={fetchPriority}
      decoding={decoding}
onError={
  handleImageError
}
    />
  );
}

export default MediaRenderer;



// Only player errors from this frame should replace playback with its thumbnail.
export function YoutubeWithFallback({ url, ...props }) {
  const [blocked, setBlocked] = useState(false);
  const box = useRef(null);
  const origin = "https://www.youtube.com";

  useEffect(() => {
    if (blocked) return undefined;
    function receive(event) {
      if (event.origin !== origin) return;
      const frame = box.current?.querySelector("iframe");
      if (!frame || event.source !== frame.contentWindow) return;
      let message = event.data;
      if (typeof message === "string") {
        try { message = JSON.parse(message); } catch { return; }
      }
      if (message?.event === "onError" ||
          (message?.event === "infoDelivery" && Number(message.info?.errorCode) > 0)) {
        setBlocked(true);
      }
    }
    window.addEventListener("message", receive);
    return () => window.removeEventListener("message", receive);
  }, [blocked]);

  function listen(event) {
    const frame = event.target;
    if (frame.tagName !== "IFRAME" || !frame.contentWindow) return;
    frame.contentWindow.postMessage(JSON.stringify({ event: "listening" }), origin);
    frame.contentWindow.postMessage(JSON.stringify({
      event: "command", func: "addEventListener", args: ["onError"]
    }), origin);
  }

  return (
    <div ref={box} onLoadCapture={listen}
      onErrorCapture={e => { if (e.target.tagName === "IFRAME") setBlocked(true); }}
      style={{ width: "100%", height: "100%", minWidth: 0 }}>
      <MediaRenderer {...props} url={url} playable={!blocked} />
    </div>
  );
}

