import trashCopy from "../utils/contentTrashCopy.json";
import React, { useState } from "react";

import {
  getWorldcupGames,
  deleteWorldcupGame,
  softDeleteWorldcupGame,
} from "../utils/supabaseWorldcupApi";

// 파일 다운로드
function downloadJson(filename, jsonObj) {
  const blob = new Blob(
    [JSON.stringify(jsonObj, null, 2)],
    {
      type: "application/json",
    }
  );

  const url = URL.createObjectURL(blob);

  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();

  setTimeout(
    () => URL.revokeObjectURL(url),
    1000
  );
}

function ManageWorldcup({
  user,
  isAdmin,
  worldcupList,
  setWorldcupList,
}) {
  const userId =
    typeof user === "object"
      ? user?.id || user?.email
      : user;

  const myWorldcups = isAdmin
    ? worldcupList
    : worldcupList.filter(
        (w) =>
          w.creator === userId ||
          w.owner === userId ||
          w.creator_id === userId
      );

  const [backupText, setBackupText] =
    useState("");

  function handleBackup() {
    const stats =
      localStorage.getItem("winnerStats");

    const comments =
      localStorage.getItem("comments");

    setBackupText(
      JSON.stringify(
        {
          worldcups: worldcupList,

          stats: stats
            ? JSON.parse(stats)
            : {},

          comments: comments
            ? JSON.parse(comments)
            : {},
        },
        null,
        2
      )
    );
  }

  function handleRestore() {
    if (
      !window.confirm(
        "복구하면 기존 데이터가 모두 덮어써집니다. 진행할까요?"
      )
    ) {
      return;
    }

    try {
      const parsed =
        JSON.parse(backupText);

      if (parsed.worldcups) {
        localStorage.setItem(
          "onepickgame_worldcupList",
          JSON.stringify(parsed.worldcups)
        );

        setWorldcupList(
          parsed.worldcups
        );
      }

      if (parsed.stats) {
        localStorage.setItem(
          "winnerStats",
          JSON.stringify(parsed.stats)
        );
      }

      if (parsed.comments) {
        localStorage.setItem(
          "comments",
          JSON.stringify(parsed.comments)
        );
      }

      alert(
        "복구 완료! 새로고침 해주세요."
      );

      setBackupText("");
    } catch (e) {
      alert(
        "복구 실패: 올바른 JSON이 아닙니다."
      );
    }
  }

  function handleDownload() {
    const stats =
      localStorage.getItem("winnerStats");

    const comments =
      localStorage.getItem("comments");

    const backupObj = {
      worldcups: worldcupList,

      stats: stats
        ? JSON.parse(stats)
        : {},

      comments: comments
        ? JSON.parse(comments)
        : {},
    };

    downloadJson(
      "onepickgame_backup.json",
      backupObj
    );
  }

  function handleCopyBackup() {
    if (!backupText) return;

    navigator.clipboard
      .writeText(backupText)
      .then(() =>
        alert("클립보드에 복사됨!")
      );
  }

  /**
   * ===================================================
   * 삭제
   *
   * 관리자 → 휴지통
   * 일반 사용자 → 휴지통
   * ===================================================
   */
async function handleDelete(cup) {

  console.log("🔥 DELETE CHECK", {
    isAdmin,
    user,
    cupId: cup.id,
    title: cup.title,
  });

  const message = isAdmin
    ? `"${cup.title}"을 휴지통으로 이동하시겠습니까?\n\n7일 후 자동으로 영구삭제됩니다. 그 전에 관리자 대시보드에서 복구할 수 있습니다.`
    : `"${cup.title}"\n\n${trashCopy.ko}`;

    if (!window.confirm(message)) {
      return;
    }

    try {
      if (isAdmin) {
        // 관리자
        await softDeleteWorldcupGame(
          cup.id
        );

        alert(
          "월드컵이 관리자 휴지통으로 이동되었습니다."
        );
      } else {
        // 일반 사용자
        await deleteWorldcupGame(
          cup.id
        );

        alert(
          "월드컵을 휴지통으로 이동했습니다."
        );
      }

      const freshList =
        await getWorldcupGames();

      setWorldcupList(freshList);
    } catch (e) {
      console.error(
        "월드컵 삭제 실패:",
        e
      );

      alert(
        e?.message ||
          "삭제 실패! 다시 시도해 주세요."
      );
    }
  }

  return (
    <div
      style={{
        maxWidth: 700,
        margin: "50px auto",
        background: "#fff",
        borderRadius: 12,
        padding: 28,
        boxShadow:
          "0 4px 16px rgba(25,32,52,0.07)",
      }}
    >
      <h2
        style={{
          fontWeight: 800,
          fontSize: 30,
          marginBottom: 22,
        }}
      >
        {isAdmin
          ? "전체 월드컵 관리 (관리자)"
          : "내가 만든 월드컵 관리"}
      </h2>

      {/* 데이터 백업/복구 */}
      <div
        style={{
          marginBottom: 38,
        }}
      >
        <h3
          style={{
            marginBottom: 10,
          }}
        >
          데이터 백업 · 복구
        </h3>

        <button
          onClick={handleBackup}
          style={{
            background: "#6650d8",
            color: "#ffffff",
            padding: "8px 20px",
            borderRadius: 8,
            border: "none",
            marginRight: 8,
            fontWeight: 700,
          }}
        >
          백업 불러오기
        </button>

        <button
          onClick={handleDownload}
          style={{
            background: "#ffffff",
            color: "#202534",
            padding: "8px 20px",
            borderRadius: 8,
            border: "none",
            marginRight: 8,
            fontWeight: 700,
          }}
        >
          JSON 다운로드
        </button>

        <button
          onClick={handleRestore}
          style={{
            background: "#d33",
            color: "#ffffff",
            padding: "8px 20px",
            borderRadius: 8,
            border: "none",
            fontWeight: 700,
          }}
        >
          복구
        </button>

        <button
          onClick={handleCopyBackup}
          style={{
            background: "#d1d5db",
            color: "#222",
            padding: "8px 18px",
            borderRadius: 8,
            border: "none",
            fontWeight: 700,
            marginLeft: 8,

            opacity: backupText
              ? 1
              : 0.6,

            cursor: backupText
              ? "pointer"
              : "not-allowed",
          }}
          disabled={!backupText}
        >
          복사
        </button>

        <textarea
          value={backupText}
          onChange={(e) =>
            setBackupText(
              e.target.value
            )
          }
          placeholder="여기에 백업 데이터를 붙여넣기 하세요"
          rows={8}
          style={{
            width: "100%",
            boxSizing: "border-box",
            marginTop: 16,
            fontSize: 17,
            borderRadius: 7,
            border:
              "1px solid #ccc",
            padding: 12,
            background: "#fafaff",
          }}
        />
      </div>

      {/* 월드컵 목록 */}
      <div>
        <h3
          style={{
            margin:
              "18px 0 6px",
            fontWeight: 700,
          }}
        >
          {isAdmin
            ? "전체 월드컵 목록"
            : "내가 만든 월드컵"}
        </h3>

        {myWorldcups.length ===
        0 ? (
          <div
            style={{
              color: "#596579",
              margin:
                "28px 0 14px",
            }}
          >
            {isAdmin
              ? "등록된 월드컵이 없습니다."
              : "아직 생성한 월드컵이 없습니다."}
          </div>
        ) : (
          <ul
            style={{
              padding: 0,
              listStyle: "none",
            }}
          >
            {myWorldcups.map(
              (cup) => (
                <li
                  key={cup.id}
                  style={{
                    padding:
                      "13px 0",
                    borderBottom:
                      "1px solid #eee",

                    display:
                      "flex",

                    alignItems:
                      "center",

                    gap: 13,
                  }}
                >
                  <div
                    style={{
                      flex: 1,
                      minWidth: 0,
                    }}
                  >
                    <b
                      style={{
                        fontSize:
                          19,
                      }}
                    >
                      {cup.title}
                    </b>

                    {(cup.desc ||
                      cup.description) && (
                      <div
                        style={{
                          color:
                            "#596579",

                          fontSize:
                            16,

                          marginTop:
                            4,
                        }}
                      >
                        {cup.desc ||
                          cup.description}
                      </div>
                    )}
                  </div>

                  <button
                    onClick={() =>
                      handleDelete(
                        cup
                      )
                    }
                    style={{
                      background:
                        "#d33",

                      color:
                        "#ffffff",

                      border:
                        "none",

                      borderRadius:
                        8,

                      fontWeight:
                        700,

                      fontSize:
                        16,

                      padding:
                        "6px 14px",

                      cursor:
                        "pointer",

                      whiteSpace:
                        "nowrap",
                    }}
                  >
                    삭제
                  </button>
                </li>
              )
            )}
          </ul>
        )}
      </div>
    </div>
  );
}

export default ManageWorldcup;