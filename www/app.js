(function ($) {
    'use strict';

    /* 状態取得に失敗しても、1回だけなら前回値を残します。
     * 続けて失敗したら「いつ時点の値か分からない」状態として画面へ出します。 */
    var STALE_AFTER_FAILURES = 2;

    var pollingTimer = null;
    var commandInFlight = false;
    var levelDirty = false;      /* 入力欄をユーザーが編集中か */
    var failureCount = 0;
    var lastFetchedAt = null;    /* 最後に状態取得へ成功したブラウザ側の時刻 */

    /* 送信した要求へ順番に番号を振り、処理した番号を覚えておきます。
     * 応答は送信順に返るとは限りません。追い越された古い応答は、
     * 成功・失敗にかかわらず捨てます。 */
    var requestSeq = 0;
    var handledSeq = 0;

    function isOutdated(seq) {
        return seq < handledSeq;
    }

    /* 応答を採用してよいかを判定し、採用するなら番号を進めます。
     * 失敗応答でも番号を進めるので、あとから届いた古い成功応答が
     * 「取得できている」状態へ戻してしまうことはありません。 */
    function acceptResponse(seq) {
        if (isOutdated(seq)) {
            return false;
        }
        handledSeq = seq;
        return true;
    }

    function showMessage(text, isError) {
        $('#message')
            .text(text)
            .toggleClass('error', Boolean(isError));
    }

    function renderFetchedAt() {
        if (lastFetchedAt === null) {
            $('#fetchedAt').text('未取得');
            return;
        }
        var age = Math.round((Date.now() - lastFetchedAt) / 1000);
        $('#fetchedAt').text(lastFetchedAt.toLocaleTimeString() + '（' + age + '秒前）');
    }

    function renderStatus(data) {
        $('#running')
            .text(data.running ? 'RUNNING' : 'STOPPED')
            .toggleClass('running', Boolean(data.running));
        $('#level').text(data.level);
        $('#updatedAt').text(new Date(data.updated_at * 1000).toLocaleString());

        /* 入力欄は「これから送る値」です。
         * ユーザーが編集を始めたら、周期取得の結果で上書きしません。 */
        if (!levelDirty) {
            $('#levelInput').val(data.level);
        }
    }

    function markFresh() {
        failureCount = 0;
        lastFetchedAt = new Date();
        $('#statusCard').removeClass('stale');
        renderFetchedAt();
    }

    function markFailed() {
        failureCount += 1;
        if (failureCount >= STALE_AFTER_FAILURES) {
            $('#statusCard').addClass('stale');
        }
        renderFetchedAt();
    }

    function setBusy(busy) {
        commandInFlight = busy;
        $('#statusCard').toggleClass('busy', busy);
        $('button, input').prop('disabled', busy);
    }

    function refreshStatus(silent) {
        if (commandInFlight) {
            return;
        }

        var seq = ++requestSeq;

        $.ajax({
            url: 'api/device.php',
            method: 'GET',
            dataType: 'json',
            cache: false,
            data: { action: 'status' },
            timeout: 2000
        }).done(function (data) {
            if (!acceptResponse(seq)) {
                return;   /* より新しい応答を処理済み。この応答は古い */
            }
            renderStatus(data);
            markFresh();
            if (!silent) {
                showMessage('装置状態を更新しました。', false);
            }
        }).fail(function (xhr) {
            if (!acceptResponse(seq)) {
                return;
            }
            markFailed();
            showMessage('状態取得に失敗しました（HTTP ' + xhr.status + '）。'
                + '表示中の値は現在値ではない可能性があります。', true);
        });
    }

    function sendCommand(payload) {
        setBusy(true);
        showMessage('装置へ要求を送信しています。', false);

        var seq = ++requestSeq;

        $.ajax({
            url: 'api/device.php',
            method: 'POST',
            dataType: 'json',
            data: payload,
            timeout: 3000
        }).done(function (data) {
            /* 操作の応答は、これより前に投げた状態取得より新しい装置状態です。
             * 番号を進めることで、遅れて届く古い応答を無効にします。 */
            if (!acceptResponse(seq)) {
                return;
            }
            /* 要求が通ったので、入力欄の編集状態を解除します。
             * 以降は装置が返した値で入力欄を追従させます。 */
            levelDirty = false;
            renderStatus(data);
            markFresh();
            showMessage('装置へ反映しました。', false);
        }).fail(function (xhr) {
            if (!acceptResponse(seq)) {
                return;
            }
            markFailed();
            var message = '操作結果を確認できませんでした（HTTP ' + xhr.status
                + '）。装置状態を再取得します。';
            if (xhr.responseJSON && xhr.responseJSON.error) {
                message += ' ' + xhr.responseJSON.error;
            }
            showMessage(message, true);
        }).always(function () {
            setBusy(false);
            refreshStatus(true);
        });
    }

    $(function () {
        $('[data-action]').on('click', function () {
            sendCommand({ action: $(this).data('action') });
        });

        $('#levelInput').on('input', function () {
            levelDirty = true;
        });

        $('#applyLevel').on('click', function () {
            var value = Number($('#levelInput').val());
            if (!Number.isInteger(value) || value < 0 || value > 100) {
                showMessage('出力レベルは0～100の整数で入力してください。', true);
                return;
            }
            sendCommand({ action: 'set_level', value: value });
        });

        refreshStatus(false);
        pollingTimer = window.setInterval(function () {
            refreshStatus(true);
            renderFetchedAt();
        }, 1000);

        $(window).on('beforeunload', function () {
            window.clearInterval(pollingTimer);
        });
    });
}(jQuery));
