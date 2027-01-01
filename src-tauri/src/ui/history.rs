use crate::model::{Status, TaskView};
use std::cmp::Reverse;

const THREE_DAYS: i64 = 72 * 60 * 60;

fn timestamp(t: &TaskView) -> i64 {
    if t.status == Status::Done && t.finished > 0 {
        t.finished
    } else {
        t.created
    }
}

pub(super) fn is_older(t: &TaskView, now: i64) -> bool {
    t.status == Status::Done && timestamp(t) < now.saturating_sub(THREE_DAYS)
}

/// Sort view references only. The manager still owns the scheduling order.
pub(super) fn arrange(rows: &mut Vec<&TaskView>, now: i64, group: bool, expanded: bool) -> usize {
    rows.sort_by_key(|t| {
        (
            group && is_older(t, now),
            Reverse(timestamp(t)),
            Reverse(t.created),
        )
    });
    if !group {
        return 0;
    }
    let recent = rows.partition_point(|t| !is_older(t, now));
    let count = rows.len() - recent;
    if !expanded {
        rows.truncate(recent);
    }
    count
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::model::{Task, TaskData};

    fn task(created: i64, finished: i64, status: Status) -> TaskView {
        Task::new(TaskData {
            created,
            finished,
            status,
            ..Default::default()
        })
        .view()
    }

    #[test]
    fn boundary_and_completion_order() {
        let now = THREE_DAYS + 100;
        let a = task(12, 100, Status::Done);
        let b = task(1, 500, Status::Done);
        let c = task(30, 99, Status::Done);
        let d = task(2, 0, Status::Done);
        let mut rows = vec![&d, &a, &c, &b];
        assert_eq!(arrange(&mut rows, now, true, true), 2);
        assert_eq!(
            rows.iter().map(|t| timestamp(t)).collect::<Vec<_>>(),
            [500, 100, 99, 2]
        );
        assert_eq!(arrange(&mut rows, now, true, false), 2);
        assert_eq!(rows.len(), 2);
        assert_eq!(arrange(&mut rows, now + 1, true, false), 1);
        assert_eq!(rows[0].finished, 500);
    }

    #[test]
    fn unfinished_stays_visible_and_search_includes_history() {
        let now = THREE_DAYS + 100;
        let a = task(1, 0, Status::Paused);
        let b = task(2, 80, Status::Done);
        let c = task(3, 0, Status::Error);
        let mut rows = vec![&a, &b, &c];
        let mut search = rows.clone();
        assert_eq!(arrange(&mut rows, now, true, false), 1);
        assert_eq!(rows.len(), 2);
        assert!(rows.iter().all(|t| t.status != Status::Done));
        assert_eq!(arrange(&mut search, now, false, false), 0);
        assert_eq!(search[0].finished, 80);
    }
}
