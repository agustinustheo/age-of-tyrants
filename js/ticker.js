// Worker: a steady beat, because browsers all but stop the timers of a page that is out of sight.
setInterval(() => postMessage(0), 50);
