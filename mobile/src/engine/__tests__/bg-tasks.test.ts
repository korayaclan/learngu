import { beforeEach, describe, expect, it } from "vitest";
import {
  __resetBgTasksForTest,
  cancelBgTask,
  completeBgTask,
  dismissDoneTasksForPath,
  getBgTasks,
  isAiTaskCancelled,
  isBgTaskCancelled,
  startBgTask,
} from "../bg-tasks";

beforeEach(() => {
  __resetBgTasksForTest();
});

describe("mobile background AI task manager", () => {
  it("tracks running -> done lifecycle and auto-dismisses when visiting target path", () => {
    const id = startBgTask({
      kind: "lesson",
      labelTr: "Günlük ders hazırlanıyor…",
      labelEn: "Preparing daily lesson…",
      doneTr: "Ders hazır!",
      doneEn: "Lesson ready!",
      href: "/lesson",
    });

    expect(getBgTasks()).toHaveLength(1);
    expect(getBgTasks()[0].status).toBe("running");
    expect(isAiTaskCancelled("lesson.verify")).toBe(false);

    completeBgTask(id, { doneTr: "Ders hazır: Past Simple" });
    expect(getBgTasks()[0].status).toBe("done");
    expect(getBgTasks()[0].doneTr).toBe("Ders hazır: Past Simple");

    dismissDoneTasksForPath("/");
    expect(getBgTasks()).toHaveLength(1);

    dismissDoneTasksForPath("/lesson");
    expect(getBgTasks()).toHaveLength(0);
  });

  it("marks cancelled lesson tasks so multi-step AI loops abort immediately", () => {
    const id = startBgTask({
      kind: "lesson",
      labelTr: "Günlük ders hazırlanıyor…",
      labelEn: "Preparing daily lesson…",
      doneTr: "Ders hazır!",
      doneEn: "Lesson ready!",
      href: "/lesson",
    });

    cancelBgTask(id);
    expect(isBgTaskCancelled(id)).toBe(true);
    expect(isAiTaskCancelled("lesson.verify")).toBe(true);
    expect(isAiTaskCancelled("lesson.fix")).toBe(true);
    expect(isAiTaskCancelled("reading.generate")).toBe(false);
  });
});
