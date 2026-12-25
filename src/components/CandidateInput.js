import { isMp4File, prepareMp4File, MP4_MAX_BYTES, MP4_SIZE_HELP } from "../utils/mp4Upload";
import VideoSourceField from "./VideoSourceField";
import Mp4Media from "./Mp4Media";
import { isGifFile, GIF_MAX_INPUT_BYTES, GIF_SIZE_HELP } from "../utils/gifUpload";
import React, {
  useEffect,
  useRef,
  useState,
} from "react";

import { useTranslation } from "react-i18next";
import { hasBadword } from "../badwords-multilang";

const DEFAULT_IMAGE = "/default-thumb.png";

// ======================================================
// YouTube video id
// ======================================================
function getYoutubeVideoId(url = "") {
  const value = String(url || "").trim();

  const patterns = [
    /youtu\.be\/([\w-]{11})/i,
    /youtube\.com\/watch\?.*v=([\w-]{11})/i,
    /youtube\.com\/embed\/([\w-]{11})/i,
    /youtube\.com\/shorts\/([\w-]{11})/i,
  ];

  for (const pattern of patterns) {
    const match = value.match(pattern);

    if (match?.[1]) {
      return match[1];
    }
  }

  return null;
}

// ======================================================
// YouTube thumbnail
// ======================================================
function getYoutubeThumb(url) {
  const videoId =
    getYoutubeVideoId(url);

  if (!videoId) {
    return null;
  }

  return `https://img.youtube.com/vi/${videoId}/mqdefault.jpg`;
}

// ======================================================
// 확장자
// ======================================================
function getFileExtension(
  url = "",
  file = null
) {
  if (file?.name) {
    return String(file.name)
      .split(".")
      .pop()
      .toLowerCase();
  }

  if (!url) {
    return "";
  }

  const cleanUrl =
    String(url)
      .split("?")[0];

  const fileName =
    cleanUrl
      .split("/")
      .pop();

  const parts =
    String(fileName)
      .split(".");

  if (parts.length <= 1) {
    return "";
  }

  return parts[
    parts.length - 1
  ].toLowerCase();
}

// ======================================================
// GIF 첫 프레임 썸네일
// ======================================================
function GifThumbnail({
  fileOrUrl,
  style,
}) {
  const canvasRef =
    useRef(null);

  useEffect(() => {
    let objectUrl = null;

    if (
      fileOrUrl instanceof File
    ) {
      objectUrl =
        URL.createObjectURL(
          fileOrUrl
        );
    } else if (
      typeof fileOrUrl ===
      "string"
    ) {
      objectUrl =
        fileOrUrl;
    } else {
      return undefined;
    }

    const img =
      new window.Image();

    img.onload = () => {
      const canvas =
        canvasRef.current;

      if (!canvas) {
        return;
      }

      canvas.width =
        img.naturalWidth ||
        img.width ||
        1;

      canvas.height =
        img.naturalHeight ||
        img.height ||
        1;

      const ctx =
        canvas.getContext(
          "2d"
        );

      if (!ctx) {
        return;
      }

      ctx.drawImage(
        img,
        0,
        0
      );
    };

    img.src =
      objectUrl;

    return () => {
      if (
        fileOrUrl instanceof File &&
        objectUrl
      ) {
        URL.revokeObjectURL(
          objectUrl
        );
      }
    };
  }, [fileOrUrl]);

  return (
    <canvas
      ref={canvasRef}
      style={{
        width: "100%",
        height: "100%",
        background: "#e3f0fb",
        objectFit: "cover",
        ...style,
      }}
    />
  );
}

// ======================================================
// CandidateInput
// ======================================================
function CandidateInput({
  value,
  onChange,
  onRemove,
  disabled,
}) {
  const { t, i18n } =
    useTranslation();

  const fileInputRef =
    useRef(null);

  const latestUrlRef =
    useRef("");

  const latestValueRef =
    useRef(value);

  const requestIdRef =
    useRef(0);

  const [
    previewUrl,
    setPreviewUrl,
  ] = useState("");

  const [
    youtubeLoading,
    setYoutubeLoading,
  ] = useState(false);

  useEffect(() => {
    latestValueRef.current =
      value;
  }, [value]);

  // ====================================================
  // 파일 미리보기 URL
  // ====================================================
  useEffect(() => {
    if (
      value.file instanceof File
    ) {
      const objectUrl =
        URL.createObjectURL(
          value.file
        );

      setPreviewUrl(
        objectUrl
      );

      return () => {
        URL.revokeObjectURL(
          objectUrl
        );
      };
    }

    if (
      typeof value.image ===
      "string"
    ) {
      setPreviewUrl(
        value.image
      );
    } else {
      setPreviewUrl("");
    }

    return undefined;
  }, [
    value.file,
    value.image,
  ]);

  const youtubeThumb =
    getYoutubeThumb(
      value.image
    );

  const ext =
    getFileExtension(
      value.image ||
        value.file?.name ||
        "",
      value.file
    );

  const isMp4 = isMp4File(value.file) || ext === "mp4" || /^data:video\/mp4/i.test(value.image || "");

  const isGif =
    ext === "gif" ||
    value.file?.type ===
      "image/gif" ||
    String(
      value.image || ""
    ).startsWith(
      "data:image/gif"
    );

  let thumb = "";

  if (youtubeThumb) {
    thumb =
      youtubeThumb;
  } else if (
    value.file instanceof File
  ) {
    thumb =
      previewUrl;
  } else if (
    String(
      value.image || ""
    ).startsWith(
      "http"
    )
  ) {
    thumb =
      value.image;
  } else if (
    String(
      value.image || ""
    ).startsWith(
      "data:image"
    )
  ) {
    thumb =
      value.image;
  }

  // ====================================================
  // 이름 변경
  // ====================================================
  function handleNameChange(
    event
  ) {
    const name =
      event.target.value;

    if (
      hasBadword(
        name,
        i18n.language
      )
    ) {
      alert(
        t(
          "badword_warning"
        ) ||
          "Contains profanity or banned words."
      );

      return;
    }

    onChange({
      ...value,
      name,
    });
  }

  function preventEnterSubmit(event) {
    if (event.key === "Enter") {
      event.preventDefault();
    }
  }

  // ====================================================
  // YouTube 제목 가져오기
  // ====================================================
  async function fetchYoutubeTitle(
    url
  ) {
    const videoId =
      getYoutubeVideoId(url);

    if (!videoId) {
      return;
    }

    // 이미 이름이 있으면 자동 제목 입력 안 함
    const currentValue =
      latestValueRef.current || {};

    if (
      String(
        currentValue.name || ""
      ).trim()
    ) {
      return;
    }

    const myRequestId =
      ++requestIdRef.current;

    try {
      setYoutubeLoading(
        true
      );

      const oembedUrl =
        `https://www.youtube.com/oembed?url=${encodeURIComponent(
          url
        )}&format=json`;

      const noembedUrl =
        `https://noembed.com/embed?url=${encodeURIComponent(
          url
        )}`;

      let data = null;

      for (const endpoint of [
        oembedUrl,
        noembedUrl,
      ]) {
        try {
          const response =
            await fetch(endpoint);

          if (!response.ok) {
            continue;
          }

          data =
            await response.json();

          if (data?.title) {
            break;
          }
        } catch (requestError) {
          console.error(
            "YouTube title endpoint failed:",
            requestError
          );
        }
      }

      if (!data?.title) {
        console.error(
          "YouTube 제목 조회 실패"
        );

        return;
      }

      if (
        myRequestId !==
        requestIdRef.current
      ) {
        return;
      }

      if (
        latestUrlRef.current !==
        url
      ) {
        return;
      }

      const youtubeTitle =
        String(
          data?.title || ""
        ).trim();

      if (!youtubeTitle) {
        return;
      }

      /*
       * 사용자 이름이 비어 있을 때만
       * YouTube 제목 자동 입력
       */
      const nextValue =
        latestValueRef.current || {};

      onChange({
        ...nextValue,
        name:
          youtubeTitle.slice(
            0,
            62
          ),
        image:
          url,
        file:
          undefined,
        fileName:
          undefined,
      });
    } catch (error) {
      console.error(
        "YouTube 제목 가져오기 실패:",
        error
      );
    } finally {
      if (
        myRequestId ===
        requestIdRef.current
      ) {
        setYoutubeLoading(
          false
        );
      }
    }
  }

  // ====================================================
  // 이미지 URL / YouTube URL
  // ====================================================
  function handleImageUrlChange(
    event
  ) {
    const url =
      event.target.value;

    const nextValue = {
      ...value,
      image:
        url,
      file:
        undefined,
      fileName:
        undefined,
    };

    latestUrlRef.current =
      url;

    latestValueRef.current =
      nextValue;

    /*
     * URL은 즉시 화면에 반영
     */
    onChange(nextValue);

    const videoId =
      getYoutubeVideoId(url);

    if (!videoId) {
      setYoutubeLoading(
        false
      );

      return;
    }

    /*
     * 이미 이름이 있으면
     * 자동 제목 가져오지 않음
     */
    if (
      String(
        value.name || ""
      ).trim()
    ) {
      return;
    }

    /*
     * 붙여넣기 직후 바로 제목 가져오기
     */
    fetchYoutubeTitle(
      url
    );
  }

  // ====================================================
  // 로컬 이미지 파일
  // ====================================================
  async function handleFileChange(
    event
  ) {
    let file =
      event.target
        .files?.[0];

    if (!file) {
      return;
    }

    const allowedExtensions =
      /\.(jpe?g|png|gif|svg|webp|avif)$/i;

    const allowedMimeTypes =
      new Set([
        "image/jpeg",
        "image/png",
        "image/gif",
        "image/svg+xml",
        "image/webp",
        "image/avif",
      ]);

    const extensionAllowed =
      allowedExtensions.test(
        file.name
      );

    const mimeAllowed =
      Boolean(
        file.type
      ) &&
      allowedMimeTypes.has(
        file.type
      );

    // 동영상 / 기타 파일 차단
    if (
      !isMp4File(file) && (!extensionAllowed ||
      (!mimeAllowed && !(isGifFile(file) && !file.type)))
    ) {
      alert(
        t(
          "only_image_file"
        ) ||
          "Only JPG, PNG, GIF, SVG, WebP, AVIF image files can be uploaded."
      );

      event.target.value =
        "";

      return;
    }

    // 원본 최대 6MB
    if (
      file.size >
      (isMp4File(file) ? MP4_MAX_BYTES : isGifFile(file) ? GIF_MAX_INPUT_BYTES : 6 * 1024 * 1024)
    ) {
      alert(
        isMp4File(file) ? MP4_SIZE_HELP : isGifFile(file) ? GIF_SIZE_HELP : t(
          "image_file_size_limit"
        ) ||
          "Only images under 6MB can be uploaded."
      );

      event.target.value =
        "";

      return;
    }

    if (isMp4File(file)) {
      try { file = await prepareMp4File(file); }
      catch (error) { alert(error.message); event.target.value = ""; return; }
    }

    onChange({
      ...value,
      file,
      image: "",
      fileName:
        file.name,
    });

    // 같은 파일 재선택 가능
    event.target.value =
      "";
  }

  return (
    <div
      style={{
        display: "flex",
        alignItems:
          "center",
        gap: 10,
        marginBottom: 14,
        padding:
          "14px 10px",
        borderRadius: 13,
        background:
          "#fafdff",
        boxShadow:
          "0 4px 16px rgba(25,32,52,0.07)",
        flexWrap: "wrap",
      }}
    >
      {/* 썸네일 */}
      <div
        style={{
          width: 60,
          height: 60,
          borderRadius: 10,
          background:
            "#e3f0fb",
          display: "flex",
          alignItems:
            "center",
          justifyContent:
            "center",
          overflow: "hidden",
          boxShadow:
            "0 4px 16px rgba(25,32,52,0.07)",
          fontSize: 30,
          color: "#5542b8",
          userSelect:
            "none",
          flexShrink: 0,
        }}
      >
        {youtubeThumb ? (
          <img
            src={
              youtubeThumb
            }
            alt={
              t("yt") ||
              "YouTube"
            }
            style={{
              width:
                "100%",
              height:
                "100%",
              objectFit:
                "cover",
            }}
          />
        ) : isMp4 && previewUrl ? (
          <Mp4Media src={previewUrl} alt={value.name || ""} />
        ) : isGif &&
          (value.file ||
            value.image) ? (
          <GifThumbnail
            fileOrUrl={
              value.file ||
              value.image
            }
          />
        ) : thumb ? (
          <img
            src={thumb}
            alt={
              t("thumb") ||
              "Thumbnail"
            }
            style={{
              width:
                "100%",
              height:
                "100%",
              objectFit:
                "cover",
            }}
            onError={(
              event
            ) => {
              event.currentTarget.src =
                DEFAULT_IMAGE;
            }}
          />
        ) : (
          <span
            style={{
              color:
                "#5542b8",
              fontSize: 28,
            }}
          >
            ?
          </span>
        )}
      </div>

      {/* 후보 이름 */}
      <div
        style={{
          width: 120,
          flexShrink: 0,
        }}
      >
        <input
          type="text"
          value={
            value.name || ""
          }
          onChange={
            handleNameChange
          }
          onKeyDown={
            preventEnterSubmit
          }
          placeholder={
            youtubeLoading
              ? "Loading..."
              : t("name") ||
                "Name"
          }
          maxLength={62}
          style={{
            width: "100%",
            padding:
              "9px 8px",
            borderRadius: 7,
            border:
              "1.2px solid #b4c4e4",
            fontSize: 17,
            fontWeight: 600,
            background:
              "#fff",
            boxSizing:
              "border-box",
          }}
          disabled={
            disabled
          }
        />
      </div>

      {/* URL / YouTube */}
      <input
        type="text"
        value={
          value.image || ""
        }
        onChange={
          handleImageUrlChange
        }
        onKeyDown={
          preventEnterSubmit
        }
        placeholder={
          t(
            "imageUrlOrYoutube"
          ) ||
          "Image URL or YouTube"
        }
        style={{
          flex: 1,
          minWidth: 180,
          padding:
            "9px 10px",
          borderRadius: 7,
          border:
            "1.2px solid #b4c4e4",
          fontSize: 17,
          background:
            "#fff",
          marginRight: 8,
          boxSizing:
            "border-box",
        }}
        disabled={
          disabled
        }
      />

      {/* 파일 선택 */}
      <button
        type="button"
        onClick={() =>
          fileInputRef.current?.click()
        }
        style={{
          background:
            "#6650d8",
          color: "#ffffff",
          border: "none",
          borderRadius: 8,
          padding:
            "8px 17px",
          fontWeight: 700,
          cursor:
            disabled
              ? "not-allowed"
              : "pointer",
          fontSize: 16.2,
          boxShadow:
            "0 4px 16px rgba(25,32,52,0.07)",
          whiteSpace:
            "nowrap",
          marginRight: 6,
          opacity:
            disabled
              ? 0.6
              : 1,
        }}
        disabled={
          disabled
        }
      >
        {t(
          "chooseFile"
        ) ||
          "Choose File"}
      </button>

      <input
        ref={
          fileInputRef
        }
        type="file"
        accept=".jpg,.jpeg,.png,.gif,.svg,.webp,.avif,.mp4,image/jpeg,image/png,image/gif,image/svg+xml,image/webp,image/avif,video/mp4"
        onChange={
          handleFileChange
        }
        style={{
          display:
            "none",
        }}
        disabled={
          disabled
        }
      />

      {/* 삭제 */}
      <button
        type="button"
        onClick={
          onRemove
        }
        style={{
          background:
            "#f8d3d3",
          color: "#b42346",
          border: "none",
          borderRadius: 8,
          fontWeight: 700,
          fontSize: 17,
          padding:
            "7px 14px",
          cursor:
            disabled
              ? "not-allowed"
              : "pointer",
          boxShadow:
            "0 4px 16px rgba(25,32,52,0.07)",
          whiteSpace:
            "nowrap",
          opacity:
            disabled
              ? 0.6
              : 1,
        }}
        disabled={
          disabled
        }
      >
        {t("delete") ||
          "Delete"}
      </button>
      <VideoSourceField
        lang={i18n.language}
        disabled={disabled}
        youtube={Boolean(youtubeThumb)}
        value={value.videoSourceUrl}
        onChange={videoSourceUrl => onChange({ ...value, videoSourceUrl })}
      />
    </div>
  );
}

export default CandidateInput;
