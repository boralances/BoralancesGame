/**
 * The Python side of Step Debug, as one object named `_kc` in the learner's program. instrumentPython() writes the
 * calls. MicroPython has no frame.f_locals, so every variable is handed over as a lambda that reads it.
 *
 * It runs under the file name "kc", which keeps its lines apart from the learner's in error reports.
 */
export const PYTHON_RECORDER = `
import json as _json
from _kc_js import post as _post
_print = print
_FUNCTION = type(lambda: 0)
def _generator():
    yield
_FUNCTIONS = (_FUNCTION, type(_generator), type([].append), type(len), type((lambda x: lambda: x)(0)))
class _Holder:
    def method(self):
        pass
_METHOD = type(_Holder().method)
_MODULE = type(_json)

def _cut(text):
    return text[:200] + '\\u2026' if len(text) > 200 else text

class _Recorder:
    def __init__(self):
        self.main = [0, 'program', 1, None, (), (), False]
        self.current = self.main
        self.names = ()
        self.program = {}
        self.ids = 0
        self.over = False
        self.crash = None
        self.returned = None
        self.room = 0

    def view(self, value, path):
        self.room -= 1
        kind = type(value)
        if value is None:
            return ['null', 'None']
        if kind is bool:
            return ['boolean', str(value)]
        if kind is int or kind is float:
            return ['number', _cut(str(value))]
        if kind is str:
            return ['string', _cut(value)]
        if kind in _FUNCTIONS or kind is _METHOD:
            try:
                return ['function', value.__name__]
            except AttributeError:
                return ['function', '']
        if kind is type:
            return ['class', value.__name__]
        if kind is _MODULE:
            return ['module', '']
        if id(value) in path:
            return ['circular', 'points back to itself']
        pairs = None
        shape = 'list'
        if kind in (list, tuple):
            pairs = enumerate(value)
        elif kind in (set, frozenset):
            shape = 'set'
            pairs = enumerate(value)
        elif kind is dict:
            shape = 'map'
            pairs = value.items()
        else:
            # Only plain attributes are read: __repr__ and properties are the learner's code and could print.
            try:
                pairs = value.__dict__.items()
                shape = 'object'
            except AttributeError:
                if isinstance(value, tuple):
                    pairs = enumerate(value)
                elif isinstance(value, dict):
                    shape = 'map'
                    pairs = value.items()
                else:
                    return ['object', _cut(repr(value))]
        total = len(value.__dict__) if shape == 'object' else len(value)
        text = kind.__name__ if shape == 'object' else kind.__name__ + '(' + str(total) + ')'
        children = []
        if len(path) < 4:
            path.append(id(value))
            for key, item in pairs:
                if len(children) >= 50 or self.room <= 0:
                    break
                if shape == 'map':
                    key = _cut(repr(key)) if type(key) in (str, int, float, bool, tuple, type(None)) else type(key).__name__
                children.append([str(key), self.view(item, path)])
            path.pop()
        return [shape, text, children, total]

    def show(self, value):
        self.room = 400
        try:
            return self.view(value, [])
        except Exception:
            return ['object', 'cannot be shown']

    def read(self, readers):
        found = []
        for name, reader in readers:
            try:
                value = reader()
            except NameError:
                continue
            found.append([name, self.show(value)])
        return found

    def scopes(self, frame, own=None):
        result = []
        if own is not None:
            result.append(['Local', [[name, self.show(own[name])] for name in own if name[:2] != '__']])
        elif frame is not self.main:
            result.append(['Local', self.read(frame[4])])
        result.append(['Closure', self.read(frame[5])])
        program = self.program
        result.append(['Global', [[name, self.show(program[name])] for name in self.names if name in program]])
        return [scope for scope in result if scope[1]]

    def record(self, kind, frame, scopes):
        stack = []
        at = frame
        while at and len(stack) < 40:
            stack.append([at[1], at[2]])
            at = at[3]
        _print(chr(0))
        self.over = _post(_json.dumps([kind, frame[2], frame[0], stack, scopes, self.returned]))
        self.returned = None

    def t(self, line, frame):
        if self.over:
            return
        self.crash = None
        self.current = frame
        frame[2] = line
        self.record('line', frame, self.scopes(frame))

    def c(self, line, frame, own):
        if self.over:
            return
        self.crash = None
        self.current = frame
        frame[2] = line
        self.record('line', frame, self.scopes(frame, own))

    def f(self, name, line, own, around):
        self.ids += 1
        self.crash = None
        self.current = [self.ids, name, line, self.current, own, around, False]
        return self.current

    def r(self, frame, value):
        frame[6] = True
        if not self.over:
            self.returned = [frame[1], self.show(value)]
        return value

    def d(self, frame):
        frame[6] = True

    def x(self, frame):
        if self.over:
            return
        if not frame[6] and not self.crash:
            self.crash = (frame, self.scopes(frame))
        self.current = frame[3]

    def i(self, line, frame, values):
        for value in values:
            yield value
            self.t(line, frame)

    def finish(self):
        if not self.over:
            self.record('end', self.main, self.scopes(self.main))

    def fail(self):
        if self.over:
            return
        if self.crash:
            self.record('error', self.crash[0], self.crash[1])
        else:
            self.record('error', self.main, self.scopes(self.main))
`;
