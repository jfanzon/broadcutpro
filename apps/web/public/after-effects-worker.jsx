(function () {
  var input = new File(config.input), output = new File(config.output);
  var result = new File(config.result), edits = config.edits;
  function quote(s) {
    return '"' + String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"')
      .replace(/\r/g, '\\r').replace(/\n/g, '\\n').replace(/\t/g, '\\t')
      .replace(/[\x00-\x1f]/g, function(c) {
        return '\\u' + ('0000' + c.charCodeAt(0).toString(16)).slice(-4);
      }) + '"';
  }
  function write(s) {
    result.encoding = "UTF-8";
    if (!result.open("w")) throw Error("Cannot write result");
    result.write(s); result.close();
  }
  try {
    if (!app.open(input)) throw Error("Project opening was cancelled.");
    var project = app.project, layers = [], changed = 0;
    for (var i = 1; i <= project.numItems; i++) {
      var comp = project.item(i);
      if (!(comp instanceof CompItem)) continue;
      for (var j = 1; j <= comp.numLayers; j++) {
        var layer = comp.layer(j), group = layer.property("ADBE Text Properties");
        if (!group) continue;
        var prop = group.property("ADBE Text Document");
        if (!prop) continue;
        if (edits) {
          for (var k = 0; k < edits.length; k++) {
            var e = edits[k];
            if (e.compId !== comp.id || e.layerIndex !== j) continue;
            if (prop.expressionEnabled) throw Error("Text controlled by an expression: " + layer.name);
            var locked = layer.locked; layer.locked = false;
            try {
              if (prop.numKeys) {
                for (var n = 1; n <= prop.numKeys; n++) {
                  var d = prop.keyValue(n); d.text = e.text; prop.setValueAtKey(n, d);
                }
              } else {
                var d = prop.value; d.text = e.text; prop.setValue(d);
              }
            } finally { layer.locked = locked; }
            changed++;
          }
        } else {
          var d = prop.numKeys ? prop.keyValue(1) : prop.value;
          layers.push('{"compId":' + comp.id + ',"layerIndex":' + j + ',"comp":' + quote(comp.name) +
            ',"name":' + quote(layer.name) + ',"text":' + quote(d.text) +
            ',"expression":' + (prop.expressionEnabled ? 'true' : 'false') + '}');
        }
      }
    }
    if (edits) {
      if (changed !== edits.length) throw Error("A text layer could not be found.");
      if (!project.save(output)) throw Error("Project save was cancelled."); write('{"ok":true}');
    } else write('{"ok":true,"layers":[' + layers.join(",") + ']}');
  } catch (e) {
    try { write('{"ok":false,"error":' + quote(e.toString()) + '}'); } catch (ignored) {}
  }
})();

