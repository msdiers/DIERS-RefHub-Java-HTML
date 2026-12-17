using System;
using System.Collections.Generic;
using System.Linq;
using System.Net;
using System.IO;
using System.Text;
using System.Runtime.InteropServices;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using System.Text.RegularExpressions;
using System.Security.Cryptography;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;

[assembly: ComVisible(false)]
[assembly: System.Reflection.AssemblyVersion("0.16.6.0")]
namespace DIERS.RefHub {
 [ComVisible(true), Guid("B65AD801-ABAF-11D0-BB8B-00A0C90F2744"), InterfaceType(ComInterfaceType.InterfaceIsDual)]
 public interface IDTExtensibility2 {
  [DispId(1)] void OnConnection([MarshalAs(UnmanagedType.IDispatch)] object app, int mode, [MarshalAs(UnmanagedType.IDispatch)] object instance, [MarshalAs(UnmanagedType.SafeArray,SafeArraySubType=VarEnum.VT_VARIANT)] ref Array custom);
  [DispId(2)] void OnDisconnection(int mode, [MarshalAs(UnmanagedType.SafeArray,SafeArraySubType=VarEnum.VT_VARIANT)] ref Array custom);
  [DispId(3)] void OnAddInsUpdate([MarshalAs(UnmanagedType.SafeArray,SafeArraySubType=VarEnum.VT_VARIANT)] ref Array custom);
  [DispId(4)] void OnStartupComplete([MarshalAs(UnmanagedType.SafeArray,SafeArraySubType=VarEnum.VT_VARIANT)] ref Array custom);
  [DispId(5)] void OnBeginShutdown([MarshalAs(UnmanagedType.SafeArray,SafeArraySubType=VarEnum.VT_VARIANT)] ref Array custom);
 }
 [ComVisible(true), Guid("000C0396-0000-0000-C000-000000000046"), InterfaceType(ComInterfaceType.InterfaceIsDual)]
 public interface IRibbonExtensibility { [DispId(1)] [return: MarshalAs(UnmanagedType.BStr)] string GetCustomUI([MarshalAs(UnmanagedType.BStr)] string ribbonID); }
 [ComVisible(true), Guid("E0B365CD-51DC-4C5F-99A1-7EA0B5FEC162"), InterfaceType(ComInterfaceType.InterfaceIsIDispatch)]
 public interface ICallbacks {
  [DispId(1)] void InsertCitation([MarshalAs(UnmanagedType.IDispatch)] object control);
  [DispId(2)] void RefreshCitations([MarshalAs(UnmanagedType.IDispatch)] object control);
  [DispId(4)] void EditCitation([MarshalAs(UnmanagedType.IDispatch)] object control);
  [DispId(5)] void ToggleAutomatic([MarshalAs(UnmanagedType.IDispatch)] object control, [MarshalAs(UnmanagedType.VariantBool)] bool pressed);
  [DispId(6)] void RibbonLoaded([MarshalAs(UnmanagedType.IDispatch)] object ribbon);
  [DispId(7)] [return: MarshalAs(UnmanagedType.VariantBool)] bool AutomaticPressed([MarshalAs(UnmanagedType.IDispatch)] object control);
  [DispId(8)] [return: MarshalAs(UnmanagedType.BStr)] string AutomaticLabel([MarshalAs(UnmanagedType.IDispatch)] object control);
  [DispId(9)] [return: MarshalAs(UnmanagedType.VariantBool)] bool AutomaticEnabled([MarshalAs(UnmanagedType.IDispatch)] object control);
  [DispId(10)] [return: MarshalAs(UnmanagedType.IDispatch)] object RibbonImage([MarshalAs(UnmanagedType.IDispatch)] object control);
  [DispId(3)] void ChooseStyle([MarshalAs(UnmanagedType.IDispatch)] object control);
 }
 [ComVisible(true), Guid("B807A309-3927-4FC1-8A1A-016200000001"), ProgId("DIERS.RefHub.WordAddin"), ClassInterface(ClassInterfaceType.None), ComDefaultInterface(typeof(ICallbacks))]
 public class WordAddin : IDTExtensibility2, IRibbonExtensibility, ICallbacks {
  dynamic word, ribbon; string ribbonState="";
  Timer timer; bool busy; string pending="", failed=""; int stableTicks; readonly HashSet<string> suspended=new HashSet<string>();
  public void OnConnection(object app,int mode,object instance,ref Array custom){word=app;timer=new Timer{Interval=1500};timer.Tick+=(s,e)=>AutoTick();timer.Start();}
  void StopTimer(){if(timer!=null){timer.Stop();timer.Dispose();timer=null;}}
  public void OnDisconnection(int mode,ref Array custom){StopTimer();ribbon=null;word=null;}
  string Fingerprint(dynamic doc){
   var parts=new List<string>();
   foreach(dynamic cc in doc.ContentControls){string tag=(string)cc.Tag;if(tag.StartsWith("RH:C:")||tag.StartsWith("RH:G:")||tag=="RH:BIB")parts.Add(((int)cc.Range.Start).ToString("D12")+"|"+tag+"|"+(string)cc.Range.Text+"|"+(tag.StartsWith("RH:G:")?Var(doc,"RHCluster_"+tag.Substring(5),""):""));}
   // Positions order fields, but ordinary prose edits must not change the digest.
   var ordered=parts.OrderBy(x=>x,StringComparer.Ordinal).Select(x=>x.Substring(13)).ToArray();
   string raw=new JavaScriptSerializer{MaxJsonLength=16000000}.Serialize(new{style=Var(doc,"RefHubCitationStyle","apa"),fields=ordered});
   using(var sha=SHA256.Create())return Convert.ToBase64String(sha.ComputeHash(Encoding.UTF8.GetBytes(raw)));
  }
  void AutoTick(){
   if(busy||word==null)return;busy=true;
   try{
    UpdateRibbon();
    if(word.Documents.Count==0)return;dynamic doc=word.ActiveDocument;
    if(doc.ReadOnly||doc.ProtectionType!=-1||doc.TrackRevisions||Var(doc,"RefHubAutomatic","1")=="0"||Var(doc,"RefHubLibraryId","")=="")return;
    string saved=Var(doc,"RefHubFingerprint","");if(saved=="")return;
    if(suspended.Contains((string)doc.FullName))return;
    if(word.Selection.Range.StoryType!=1)return;
    string now=Fingerprint(doc);string key=(string)doc.FullName+"|"+now;
    if(now==saved){pending="";stableTicks=0;failed="";return;}
    if(key==failed)return;
    if(key!=pending){pending=key;stableTicks=0;return;}
    if(++stableTicks<2)return;
    try{Execute("auto");failed="";}catch(Exception e){failed=key;try{word.StatusBar="DIERS RefHub: "+e.Message+" – Aktualisieren zum Wiederholen.";}catch(Exception){}if(e.Message.StartsWith("Word-Änderung")){suspended.Add((string)doc.FullName);MessageBox.Show(e.Message,"DIERS RefHub");}}
   }catch(Exception){}finally{busy=false;}
  }

  public void OnAddInsUpdate(ref Array custom){}
  public void OnStartupComplete(ref Array custom){}
  public void OnBeginShutdown(ref Array custom){StopTimer();}
  public string GetCustomUI(string ribbonID){return @"<customUI xmlns='http://schemas.microsoft.com/office/2009/07/customui' onLoad='RibbonLoaded'><ribbon><tabs><tab id='rhTab' label='DIERS RefHub'><group id='rhGroup' label='Zitationen / Citations'><button id='rhInsert' label='Zitat einfügen' size='large' showImage='true' getImage='RibbonImage' onAction='InsertCitation'/><button id='rhEdit' label='Zitat bearbeiten' size='large' showImage='true' getImage='RibbonImage' onAction='EditCitation'/><separator id='rhSep1'/><button id='rhRefresh' label='Aktualisieren' size='large' showImage='true' getImage='RibbonImage' onAction='RefreshCitations'/><button id='rhStyle' label='Zitierstil' size='large' showImage='true' getImage='RibbonImage' onAction='ChooseStyle'/></group><group id='rhAutoGroup' label='Automatische Aktualisierung'><toggleButton id='rhAuto' size='large' showImage='true' getImage='RibbonImage' getLabel='AutomaticLabel' getPressed='AutomaticPressed' getEnabled='AutomaticEnabled' onAction='ToggleAutomatic'/></group></tab></tabs></ribbon></customUI>";}
  // .NET Framework converts the generated image to the Office OLE picture interface.
  sealed class RibbonPicture : AxHost { private RibbonPicture():base("00000000-0000-0000-0000-000000000000"){} public static object ConvertImage(Image image){return GetIPictureDispFromPicture(image);} }
  readonly Dictionary<string,object> images=new Dictionary<string,object>();
  public object RibbonImage(object control){dynamic c=control;string id=(string)c.Id;return GetIcon(id);}
  public object GetIcon(string id){
   string key=id=="rhAuto"?(AutomaticPressed(null)?"autoOn":"autoOff"):id;
   object existing;if(images.TryGetValue(key,out existing))return existing;
   using(var bmp=new Bitmap(32,32,PixelFormat.Format32bppArgb)){
    using(var g=Graphics.FromImage(bmp)){
     g.Clear(Color.Transparent);g.SmoothingMode=SmoothingMode.AntiAlias;
     Color blue=Color.FromArgb(0,145,194), ink=Color.FromArgb(30,58,76);
     using(var pen=new Pen(blue,2.4f))using(var dark=new Pen(ink,2.0f))using(var brush=new SolidBrush(blue)){
      pen.StartCap=pen.EndCap=LineCap.Round;dark.StartCap=dark.EndCap=LineCap.Round;
      if(key=="rhInsert"||key=="rhEdit"){
       g.DrawRectangle(dark,4,3,18,24);g.DrawLine(dark,8,9,17,9);g.DrawLine(dark,8,14,17,14);g.DrawLine(dark,8,19,14,19);
       if(key=="rhInsert"){g.DrawLine(pen,19,23,29,23);g.DrawLine(pen,24,18,24,28);}else{g.DrawLine(pen,17,25,27,15);g.DrawLine(pen,18,26,28,16);g.DrawLine(dark,16,27,19,26);}
      }else if(key=="rhRefresh"){g.DrawArc(pen,5,5,22,22,35,285);g.FillPolygon(brush,new[]{new Point(27,4),new Point(28,15),new Point(18,11)});}
      else if(key=="rhStyle"){g.DrawLines(dark,new[]{new Point(3,5),new Point(15,8),new Point(15,27),new Point(3,24),new Point(3,5)});g.DrawLines(pen,new[]{new Point(17,8),new Point(29,5),new Point(29,24),new Point(17,27),new Point(17,8)});g.DrawLine(dark,7,11,11,12);g.DrawLine(pen,21,12,25,11);}
      else {bool on=key=="autoOn";using(var track=new SolidBrush(on?Color.FromArgb(24,145,100):Color.FromArgb(116,126,135)))using(var white=new SolidBrush(Color.White)){g.FillEllipse(track,3,9,14,14);g.FillEllipse(track,15,9,14,14);g.FillRectangle(track,10,9,12,14);g.FillEllipse(white,on?17:5,11,10,10);}}
     }
    }
    object pic=RibbonPicture.ConvertImage(bmp);images.Add(key,pic);return pic;
   }
  }
  public void RibbonLoaded(object value){ribbon=value;ribbonState="";}
  public bool AutomaticEnabled(object control){try{return word!=null&&word.Documents.Count>0&&!word.ActiveDocument.ReadOnly&&word.ActiveDocument.ProtectionType==-1&&!word.ActiveDocument.TrackRevisions;}catch(Exception){return false;}}
  public bool AutomaticPressed(object control){try{return word!=null&&word.Documents.Count>0&&Var(word.ActiveDocument,"RefHubAutomatic","1")=="1";}catch(Exception){return false;}}
  public string AutomaticLabel(object control){return AutomaticPressed(control)?"Automatik aktiv":"Automatik inaktiv";}
  void UpdateRibbon(){try{string state=(word.Documents.Count>0?(string)word.ActiveDocument.FullName:"")+"|"+AutomaticPressed(null)+"|"+AutomaticEnabled(null);if(state!=ribbonState&&ribbon!=null){ribbonState=state;ribbon.InvalidateControl("rhAuto");}}catch(Exception){}}
  public void InsertCitation(object control){Run("insert");}
  public void RefreshCitations(object control){Run("refresh");}
  public void ChooseStyle(object control){Run("style");}
  public void EditCitation(object control){Run("edit");}
  public void ToggleAutomatic(object control,bool pressed){Run(pressed?"toggleOn":"toggleOff");ribbonState="";UpdateRibbon();}
  void Run(string action){if(busy)return;busy=true;try{Execute(action);if(word.Documents.Count>0)suspended.Remove((string)word.ActiveDocument.FullName);failed="";pending="";stableTicks=0;}catch(Exception e){if(e.Message.StartsWith("Word-Änderung")&&word.Documents.Count>0)suspended.Add((string)word.ActiveDocument.FullName);MessageBox.Show(e.Message,"DIERS RefHub",MessageBoxButtons.OK,MessageBoxIcon.Warning);}finally{busy=false;}}
  static string Var(dynamic doc,string name,string fallback){try{return (string)doc.Variables.Item(name).Value;}catch(COMException){return fallback;}}
  static void SetVar(dynamic doc,string name,string value){try{doc.Variables.Item(name).Value=value;}catch(COMException){doc.Variables.Add(name,value);}}
  class Marker { public dynamic Control; public int Start; public string[] Ids; }
  static Dictionary<string,object> Dict(object o){return (Dictionary<string,object>)o;}
  static object[] Arr(object o){return ((System.Collections.IEnumerable)o).Cast<object>().ToArray();}
  static string Text(Dictionary<string,object> d,string key){return Convert.ToString(d[key]);}
  static string[] IDs(dynamic doc,string tag){
   string raw=tag.StartsWith("RH:C:")?tag.Substring(5):Var(doc,"RHCluster_"+tag.Substring(5),"");
   string[] ids=raw.Split(',');if(ids.Length>100||ids.Any(x=>!Regex.IsMatch(x,@"^[A-Za-z0-9-]{2,100}$")))throw new Exception("Zitationsmarker unvollständig (z. B. aus anderem Dokument kopiert). Keine Änderung.");return ids;
  }
  void Execute(string action){
   if(word==null||word.Documents.Count==0)throw new Exception("Bitte ein Word-Dokument öffnen.");
   dynamic doc=word.ActiveDocument;
   if(doc.ReadOnly||doc.ProtectionType!=-1||doc.TrackRevisions)throw new Exception("Schreibgeschütztes/geschütztes Dokument oder Änderungsverfolgung aktiv. Keine Änderung.");
   if((int)doc.SaveFormat==0)throw new Exception("Bitte als modernes Word-Dokument (.docx) speichern.");
   if(action=="toggleOn"||action=="toggleOff"){SetVar(doc,"RefHubAutomatic",action=="toggleOn"?"1":"0");return;}
   var markers=new List<Marker>(); dynamic bib=null;
   foreach(dynamic cc in doc.ContentControls){string tag=(string)cc.Tag;if(!tag.StartsWith("RH:C:")&&!tag.StartsWith("RH:G:")&&tag!="RH:BIB")continue;
    if(cc.Range.StoryType!=1||cc.LockContents||(tag=="RH:BIB"&&cc.LockContentControl))throw new Exception("RefHub-Marker außerhalb Haupttext oder gesperrt.");
    if(tag=="RH:BIB"){if(bib!=null)throw new Exception("Mehrere Literaturverzeichnisse gefunden.");bib=cc;}
    else markers.Add(new Marker{Control=cc,Start=(int)cc.Range.Start,Ids=IDs(doc,tag)});
   }
   foreach(dynamic candidate in doc.ContentControls){
    string tag=(string)candidate.Tag;
    if(!tag.StartsWith("RH:C:")&&!tag.StartsWith("RH:G:")&&tag!="RH:BIB")continue;
    foreach(dynamic other in doc.ContentControls){if((string)candidate.ID==(string)other.ID||other.Range.StoryType!=1)continue;
     if((int)candidate.Range.Start<(int)other.Range.End&&(int)other.Range.Start<(int)candidate.Range.End)throw new Exception("Überlappende oder verschachtelte Inhaltssteuerelemente. Keine Änderung.");}
   }
   markers=markers.OrderBy(m=>m.Start).ToList();
   string style=Var(doc,"RefHubCitationStyle","apa"); var api=new LocalApi();
   string binding=Var(doc,"RefHubLibraryId","");
   var library=api.Get("/api/word/live/references?libraryId="+Uri.EscapeDataString(binding));
   string libraryId=Text(library,"libraryId");
   if(binding==""&&markers.Count>0){if(action=="auto")return;if(MessageBox.Show("Dieses ältere Dokument besitzt noch keine Bibliotheksbindung. Mit der aktuell geöffneten RefHub-Bibliothek verknüpfen?","DIERS RefHub",MessageBoxButtons.YesNo,MessageBoxIcon.Question)!=DialogResult.Yes)return;}
   string[] selected=null; int pos=-1; string clusterKey=null; Marker editing=null;

   if(action=="insert"){
    dynamic sel=word.Selection;if(sel.Start!=sel.End||sel.Range.StoryType!=1)throw new Exception("Bitte eine Einfügemarke im Haupttext setzen (keine Auswahl).");
    pos=(int)sel.Start;
    foreach(dynamic existing in doc.ContentControls){if(existing.Range.StoryType==1&&pos>=(int)existing.Range.Start&&pos<=(int)existing.Range.End)throw new Exception("Bitte außerhalb vorhandener Inhaltssteuerelemente einfügen.");}
    if(markers.Any(m=>pos>=m.Start&&pos<=(int)m.Control.Range.End)||(bib!=null&&pos>=(int)bib.Range.Start&&pos<=(int)bib.Range.End))throw new Exception("Bitte außerhalb vorhandener RefHub-Felder einfügen.");
    using(var dialog=new SourceDialog(api,libraryId,null)){if(dialog.ShowDialog(new WordOwner((int)word.ActiveWindow.Hwnd))!=DialogResult.OK)return;selected=dialog.SelectedIds;}
    clusterKey=Guid.NewGuid().ToString("N");
    markers.Add(new Marker{Start=pos,Ids=selected});markers=markers.OrderBy(m=>m.Start).ToList();
   }else if(action=="edit"){
    if(word.Selection.Range.StoryType!=1)throw new Exception("Bitte eine Zitation im Haupttext auswählen.");
    int a=(int)word.Selection.Start,b=(int)word.Selection.End;
    var matches=markers.Where(m=>a>=m.Start&&b<=(int)m.Control.Range.End).ToArray();
    if(matches.Length!=1)throw new Exception("Bitte Cursor eindeutig in eine vorhandene RefHub-Zitation setzen.");
    editing=matches[0];
    using(var dialog=new SourceDialog(api,libraryId,editing.Ids)){if(dialog.ShowDialog(new WordOwner((int)word.ActiveWindow.Hwnd))!=DialogResult.OK)return;editing.Ids=dialog.SelectedIds;}
    clusterKey=Guid.NewGuid().ToString("N");
   }else if(action=="style"){
    var styles=Arr(api.Get("/api/word/live/references?libraryId="+Uri.EscapeDataString(libraryId))["styles"]).Select(x=>Convert.ToString(x)).Where(x=>!x.EndsWith("-preview")).ToArray();
    using(var dialog=new StyleDialog(styles,style,api,libraryId,markers.Select(m=>m.Ids).ToArray())){if(dialog.ShowDialog(new WordOwner((int)word.ActiveWindow.Hwnd))!=DialogResult.OK)return;style=dialog.Style;}
   }
   if(style.EndsWith("-preview"))style="apa";
   var result=api.Post("/api/word/live/render",new{ids=markers.Select(m=>m.Ids).ToArray(),style=style,libraryId=libraryId});
   if(Text(result,"libraryId")!=libraryId)throw new Exception("Bibliothek gewechselt. Keine Änderung.");
   var citations=Arr(result["citationClusters"]);var entries=Arr(result["bibliographyEntries"]);
   if(citations.Length!=markers.Count)throw new Exception("Unvollständige Zitationsausgabe.");
   // Validate every formatted payload before editing the document.
   foreach(var c in citations)ValidateRuns(Arr(Dict(c)["runs"]));foreach(var e in entries)ValidateRuns(Arr(Dict(e)["runs"]));
   if(entries.Length>0){var checkedLayout=Dict(result["wordBibliographyLayout"]);foreach(string k in new[]{"hangingIndentPoints","lineSpacing","entrySpacing"}){double v=Convert.ToDouble(checkedLayout[k]);if(double.IsNaN(v)||double.IsInfinity(v)||v<0||v>200)throw new Exception("Ungültiges Bibliografie-Layout.");}}
   dynamic keepSelection=null;
   if(action=="auto"){
    int a=(int)word.Selection.Start,b=(int)word.Selection.End;
    if(markers.Any(m=>a<(int)m.Control.Range.End&&b>=m.Start)||(bib!=null&&a<(int)bib.Range.End&&b>=(int)bib.Range.Start))return;
    keepSelection=word.Selection.Range.Duplicate;
   }
   dynamic undo=word.UndoRecord;undo.StartCustomRecord("DIERS RefHub");
   try{
    if(selected!=null){dynamic cc=doc.ContentControls.Add(0,doc.Range(pos,pos));cc.Title="DIERS RefHub Zitation";if(selected.Length==1&&selected[0].Length<=59){cc.Tag="RH:C:"+selected[0];}else{cc.Tag="RH:G:"+clusterKey;SetVar(doc,"RHCluster_"+clusterKey,string.Join(",",selected));}markers.First(m=>m.Control==null).Control=cc;}
    if(editing!=null){dynamic cc=editing.Control;if(editing.Ids.Length==1&&editing.Ids[0].Length<=59)cc.Tag="RH:C:"+editing.Ids[0];else{SetVar(doc,"RHCluster_"+clusterKey,string.Join(",",editing.Ids));cc.Tag="RH:G:"+clusterKey;}}
    for(int i=markers.Count-1;i>=0;i--)WriteRuns(doc,markers[i].Control,Arr(Dict(citations[i])["runs"]),false,0);
    if(bib==null&&entries.Length>0){dynamic end=doc.Range(doc.Content.End-1,doc.Content.End-1);end.InsertAfter("\r");bib=doc.ContentControls.Add(0,doc.Range(doc.Content.End-1,doc.Content.End-1));bib.Tag="RH:BIB";bib.Title="DIERS RefHub Literaturverzeichnis";}
    if(bib!=null){var all=new List<object>();for(int i=0;i<entries.Length;i++){if(i>0)all.Add(new Dictionary<string,object>{{"text","\r"},{"format",new Dictionary<string,object>()}});all.AddRange(Arr(Dict(entries[i])["runs"]));}if(entries.Length==0){bib.Delete(true);}else{var layout=Dict(result["wordBibliographyLayout"]);WriteRuns(doc,bib,all.ToArray(),true,Convert.ToInt32(layout["hangingIndentPoints"]));dynamic paragraph=bib.Range.ParagraphFormat;int line=Convert.ToInt32(layout["lineSpacing"]);paragraph.LineSpacingRule=line==1?0:line==2?2:5;if(line>2)paragraph.LineSpacing=line*12;paragraph.SpaceAfterAuto=0;paragraph.LineUnitAfter=Convert.ToSingle(layout["entrySpacing"]);paragraph.SpaceBefore=0;}}
    SetVar(doc,"RefHubCitationStyle",style);
    SetVar(doc,"RefHubLibraryId",libraryId);
    SetVar(doc,"RefHubFingerprint",Fingerprint(doc));
   }catch(Exception e){throw new Exception("Word-Änderung nicht vollständig: "+e.Message+". Bitte den RefHub-Schritt mit Strg+Z rückgängig machen und nicht speichern.");}finally{undo.EndCustomRecord();}
   if(keepSelection!=null){try{keepSelection.Select();}catch(COMException){}}
   if(selected!=null){dynamic cc=markers.First(m=>m.Ids==selected).Control;word.Selection.SetRange(cc.Range.End,cc.Range.End);}
  }
  static void ValidateRuns(object[] runs){foreach(var item in runs){var d=Dict(item);string s=Text(d,"text");if(s.IndexOf('\0')>=0)throw new Exception("Ungültiger Text");var fmt=Dict(d["format"]);foreach(var key in new[]{"italic","bold","smallCaps","strike","subscript","superscript"})Flag(fmt,key);}}
  static int Flag(Dictionary<string,object> fmt,string key){object v;return fmt.TryGetValue(key,out v)&&Convert.ToBoolean(v)?-1:0;}
  static void WriteRuns(dynamic doc,dynamic cc,object[] runs,bool bibliography,int hanging){
   string text=string.Concat(runs.Select(x=>Text(Dict(x),"text")));int start=(int)cc.Range.Start;
   cc.Range.Text=text;int offset=0;
   foreach(var item in runs){var d=Dict(item);string s=Text(d,"text");var f=Dict(d["format"]);if(s.Length==0)continue;dynamic range=doc.Range(start+offset,start+offset+s.Length);dynamic font=range.Font;font.Italic=Flag(f,"italic");font.Bold=Flag(f,"bold");font.SmallCaps=Flag(f,"smallCaps");font.StrikeThrough=Flag(f,"strike");font.Subscript=0;font.Superscript=0;if(Flag(f,"subscript")!=0)font.Subscript=-1;if(Flag(f,"superscript")!=0)font.Superscript=-1;offset+=s.Length;}
   if(bibliography){cc.Range.ParagraphFormat.LeftIndent=hanging;cc.Range.ParagraphFormat.FirstLineIndent=-hanging;}
  }
 }
 internal class WordOwner:IWin32Window { public IntPtr Handle{get;private set;} internal WordOwner(int hwnd){Handle=new IntPtr(hwnd);} }
 internal class LocalApi {
  readonly JavaScriptSerializer json=new JavaScriptSerializer{MaxJsonLength=16000000,RecursionLimit=100}; string root;
  public LocalApi(){for(int p=8850;p<=8854;p++){try{root="http://127.0.0.1:"+p;var h=Get("/api/health");if((string)h["app"]=="DIERS RefHub"&&(string)h["version"]=="0.16.6")return;}catch(Exception){}}throw new Exception("RefHub v0.16.6 nicht erreichbar. Bitte passende Version starten.");}
  public Dictionary<string,object> Get(string path){return Request(path,null);}
  public Dictionary<string,object> Post(string path,object body){return Request(path,body);}
  Dictionary<string,object> Request(string path,object body){var r=(HttpWebRequest)WebRequest.Create(root+path);r.Proxy=null;r.AllowAutoRedirect=false;r.Timeout=body==null?3000:60000;r.ReadWriteTimeout=r.Timeout;if(body!=null){r.Method="POST";r.ContentType="application/json; charset=utf-8";byte[] bytes=Encoding.UTF8.GetBytes(json.Serialize(body));r.ContentLength=bytes.Length;using(var stream=r.GetRequestStream())stream.Write(bytes,0,bytes.Length);}try{using(var resp=r.GetResponse())using(var reader=new StreamReader(resp.GetResponseStream(),Encoding.UTF8))return (Dictionary<string,object>)json.DeserializeObject(reader.ReadToEnd());}catch(WebException e){if(e.Response!=null){using(var resp=e.Response)using(var reader=new StreamReader(resp.GetResponseStream(),Encoding.UTF8)){var err=(Dictionary<string,object>)json.DeserializeObject(reader.ReadToEnd());if(err.ContainsKey("error"))throw new Exception(Convert.ToString(err["error"]));}}throw;}}
 }
 internal class SourceDialog:Form {
  readonly TextBox query=new TextBox{Dock=DockStyle.Fill};
  readonly ListBox results=new ListBox{Dock=DockStyle.Fill,SelectionMode=SelectionMode.MultiExtended,DisplayMember="Label",HorizontalScrollbar=true};
  readonly ListBox basket=new ListBox{Dock=DockStyle.Fill,SelectionMode=SelectionMode.MultiExtended,DisplayMember="Label",HorizontalScrollbar=true};
  readonly LocalApi api; readonly string libraryId;
  internal string[] SelectedIds;
  class Item{public string Id{get;set;}public string Label{get;set;}}
  internal SourceDialog(LocalApi a,string binding,string[] initial){
   api=a;libraryId=binding;Text="DIERS RefHub – Referenzen auswählen";Width=1050;Height=550;MinimumSize=new System.Drawing.Size(650,350);StartPosition=FormStartPosition.CenterParent;
   var top=new TableLayoutPanel{Dock=DockStyle.Top,Height=34,ColumnCount=2};top.ColumnStyles.Add(new ColumnStyle(SizeType.Percent,100));top.ColumnStyles.Add(new ColumnStyle(SizeType.Absolute,100));
   var search=new Button{Text="Suchen",Dock=DockStyle.Fill};top.Controls.Add(query,0,0);top.Controls.Add(search,1,0);
   var center=new TableLayoutPanel{Dock=DockStyle.Fill,ColumnCount=2,RowCount=3};center.ColumnStyles.Add(new ColumnStyle(SizeType.Percent,58));center.ColumnStyles.Add(new ColumnStyle(SizeType.Percent,42));center.RowStyles.Add(new RowStyle(SizeType.Absolute,24));center.RowStyles.Add(new RowStyle(SizeType.Percent,100));center.RowStyles.Add(new RowStyle(SizeType.Absolute,32));
   center.Controls.Add(new Label{Text="Suchergebnisse (Strg/Umschalt für Mehrfachauswahl)",Dock=DockStyle.Fill},0,0);center.Controls.Add(new Label{Text="Quellen für dieses Zitat",Dock=DockStyle.Fill},1,0);
   center.Controls.Add(results,0,1);center.Controls.Add(basket,1,1);
   var add=new Button{Text="Auswahl übernehmen →",Dock=DockStyle.Fill};var remove=new Button{Text="Auswahl entfernen",Dock=DockStyle.Fill};center.Controls.Add(add,0,2);center.Controls.Add(remove,1,2);
   var bottom=new FlowLayoutPanel{Dock=DockStyle.Bottom,Height=42,FlowDirection=FlowDirection.RightToLeft};var ok=new Button{Text="Einfügen",Width=100};var cancel=new Button{Text="Abbrechen",DialogResult=DialogResult.Cancel,Width=100};bottom.Controls.Add(ok);bottom.Controls.Add(cancel);
   Controls.Add(center);Controls.Add(top);Controls.Add(bottom);CancelButton=cancel;
   search.Click+=(s,e)=>Search();query.KeyDown+=(s,e)=>{if(e.KeyCode==Keys.Enter){e.SuppressKeyPress=true;Search();}};
   add.Click+=(s,e)=>AddSelected();results.DoubleClick+=(s,e)=>AddSelected();
   remove.Click+=(s,e)=>{foreach(Item item in basket.SelectedItems.Cast<Item>().ToArray())basket.Items.Remove(item);};
   ok.Click+=(s,e)=>{if(basket.Items.Count==0&&initial==null)AddSelected();SelectedIds=basket.Items.Cast<Item>().Select(x=>x.Id).ToArray();if(SelectedIds.Length>0){DialogResult=DialogResult.OK;Close();}};
   if(initial!=null){ok.Text="Übernehmen";var data=api.Get("/api/word/live/references?libraryId="+Uri.EscapeDataString(libraryId)+"&ids="+Uri.EscapeDataString(string.Join(",",initial)));foreach(object o in (System.Collections.IEnumerable)data["references"]){var d=(Dictionary<string,object>)o;basket.Items.Add(new Item{Id=(string)d["id"],Label=(string)d["label"]});}}
   Shown+=(s,e)=>Search();
  }
  void AddSelected(){foreach(Item item in results.SelectedItems.Cast<Item>()){if(!basket.Items.Cast<Item>().Any(x=>x.Id==item.Id)){if(basket.Items.Count>=100){MessageBox.Show("Maximal 100 Quellen pro Zitat.","RefHub");break;}basket.Items.Add(item);}}}
  void Search(){try{var data=api.Get("/api/word/live/references?libraryId="+Uri.EscapeDataString(libraryId)+"&q="+Uri.EscapeDataString(query.Text));results.Items.Clear();foreach(object o in (System.Collections.IEnumerable)data["references"]){var d=(Dictionary<string,object>)o;results.Items.Add(new Item{Id=(string)d["id"],Label=(string)d["label"]});}}catch(Exception e){results.Items.Clear();MessageBox.Show(e.Message,"RefHub");}}
 }
 internal class StyleDialog:Form {
  internal string Style;
  static readonly Color Accent=Color.FromArgb(0,170,250), Ink=Color.FromArgb(30,49,65), Muted=Color.FromArgb(83,101,115);
  readonly TextBox search=new TextBox{Dock=DockStyle.Fill,BorderStyle=BorderStyle.FixedSingle};
  readonly ListBox list=new ListBox{Dock=DockStyle.Fill,IntegralHeight=false,BorderStyle=BorderStyle.None,DrawMode=DrawMode.OwnerDrawFixed,ItemHeight=38};
  readonly RichTextBox preview=new RichTextBox{Dock=DockStyle.Fill,ReadOnly=true,BackColor=Color.White,BorderStyle=BorderStyle.None,DetectUrls=false};
  readonly Label status=new Label{Dock=DockStyle.Fill,ForeColor=Muted,TextAlign=ContentAlignment.MiddleLeft,AutoEllipsis=true};
  readonly Button ok=new Button{Text="Stil übernehmen",Width=150,Height=38};
  string[] styles; readonly LocalApi client; readonly Dictionary<string,string> labels=new Dictionary<string,string>(); readonly string libraryId; readonly string[][] clusters;
  readonly Timer delay=new Timer{Interval=220}; int generation; bool populating, running, closed;
  class Item {public string Id;public string Title;public override string ToString(){return Title;} }
  string Name(string id){if(labels.ContainsKey(id))return labels[id];return id=="apa"?"APA 7":id=="nature"?"Nature":id=="vancouver"?"Vancouver":id=="elsevier-harvard"?"Elsevier Harvard":id;}
  static Button StyleButton(Button b,bool primary){b.FlatStyle=FlatStyle.Flat;b.FlatAppearance.BorderColor=primary?Accent:Color.FromArgb(211,222,230);b.BackColor=primary?Accent:Color.White;b.ForeColor=primary?Color.FromArgb(12,38,53):Ink;b.UseVisualStyleBackColor=false;return b;}
  static Label Heading(string text){return new Label{Text=text,Dock=DockStyle.Fill,Font=new Font("Segoe UI",12,FontStyle.Bold),ForeColor=Ink,TextAlign=ContentAlignment.MiddleLeft};}
  internal StyleDialog(string[] values,string active,LocalApi client,string binding,string[][] citations){
   styles=values;this.client=client;libraryId=binding;clusters=citations;Style=active;
   Text="DIERS RefHub – Zitierstil auswählen";Size=new Size(940,620);MinimumSize=new Size(680,460);StartPosition=FormStartPosition.CenterParent;Font=new Font("Segoe UI",10);BackColor=Color.White;ForeColor=Ink;AutoScaleMode=AutoScaleMode.Dpi;
   var layout=new TableLayoutPanel{Dock=DockStyle.Fill,ColumnCount=2,RowCount=4,Padding=new Padding(20),BackColor=Color.White};
   layout.ColumnStyles.Add(new ColumnStyle(SizeType.Percent,34));layout.ColumnStyles.Add(new ColumnStyle(SizeType.Percent,66));
   layout.RowStyles.Add(new RowStyle(SizeType.Absolute,42));layout.RowStyles.Add(new RowStyle(SizeType.Absolute,34));layout.RowStyles.Add(new RowStyle(SizeType.Percent,100));layout.RowStyles.Add(new RowStyle(SizeType.Absolute,58));
   layout.Controls.Add(Heading("Zitierstil auswählen"),0,0);layout.Controls.Add(Heading("Dokumentvorschau"),1,0);
   search.Margin=new Padding(0,2,18,6);layout.Controls.Add(search,0,1);layout.Controls.Add(status,1,1);
   list.Margin=new Padding(0,4,18,4);layout.Controls.Add(list,0,2);preview.Margin=new Padding(0,4,0,4);layout.Controls.Add(preview,1,2);
   var bottom=new FlowLayoutPanel{Dock=DockStyle.Fill,FlowDirection=FlowDirection.RightToLeft,Padding=new Padding(0,8,0,0)};var cancel=StyleButton(new Button{Text="Abbrechen",DialogResult=DialogResult.Cancel,Width=120,Height=38},false);bottom.Controls.Add(StyleButton(ok,true));bottom.Controls.Add(cancel);var manage=StyleButton(new Button{Text="Weitere Stile / Verwaltung",Width=220,Height=38},false);bottom.Controls.Add(manage);manage.Click+=(sender,e)=>ManageStyles();layout.Controls.Add(bottom,0,3);layout.SetColumnSpan(bottom,2);Controls.Add(layout);CancelButton=cancel;AcceptButton=ok;
   list.DrawItem+=(sender,e)=>{if(e.Index<0)return;bool selected=(e.State&DrawItemState.Selected)!=0;using(var bg=new SolidBrush(selected?Color.FromArgb(225,245,255):Color.FromArgb(246,249,251)))e.Graphics.FillRectangle(bg,e.Bounds);if(selected)using(var bar=new SolidBrush(Accent))e.Graphics.FillRectangle(bar,e.Bounds.X,e.Bounds.Y,4,e.Bounds.Height);TextRenderer.DrawText(e.Graphics,list.Items[e.Index].ToString(),list.Font,new Rectangle(e.Bounds.X+12,e.Bounds.Y,e.Bounds.Width-16,e.Bounds.Height),Ink,TextFormatFlags.VerticalCenter|TextFormatFlags.EndEllipsis);e.DrawFocusRectangle();};
   search.TextChanged+=(sender,e)=>Populate();list.SelectedIndexChanged+=(sender,e)=>{if(!populating)QueuePreview();};
   delay.Tick+=(sender,e)=>{delay.Stop();Preview();};Shown+=(sender,e)=>QueuePreview();FormClosed+=(sender,e)=>{closed=true;generation++;delay.Stop();delay.Dispose();};
   ok.Click+=(sender,e)=>{var item=list.SelectedItem as Item;if(item!=null){Style=item.Id;DialogResult=DialogResult.OK;Close();}};ReloadStyles();Populate();
  }
  void ReloadStyles(){
   var data=client.Post("/api/word/styles",new{action="list"});var visible=new List<string>();labels.Clear();
   foreach(object o in (System.Collections.IEnumerable)data["styles"]){var row=(Dictionary<string,object>)o;string id=Convert.ToString(row["id"]);labels[id]=Convert.ToString(row["title"]);if(!Convert.ToBoolean(row["hidden"])||id==Style)visible.Add(id);}
   styles=visible.OrderBy(x=>Name(x),StringComparer.CurrentCultureIgnoreCase).ToArray();
  }
  void ManageStyles(){
   try{using(var dialog=new StyleManagerDialog(client)){dialog.ShowDialog(this);ReloadStyles();Populate();}}catch(Exception e){MessageBox.Show(this,e.Message,"RefHub");}
  }
  void Populate(){populating=true;try{var selected=list.SelectedItem as Item;string keep=selected==null?Style:selected.Id;list.BeginUpdate();try{list.Items.Clear();foreach(string id in styles.Where(x=>Name(x).IndexOf(search.Text,StringComparison.CurrentCultureIgnoreCase)>=0||x.IndexOf(search.Text,StringComparison.OrdinalIgnoreCase)>=0))list.Items.Add(new Item{Id=id,Title=Name(id)});for(int i=0;i<list.Items.Count;i++)if(((Item)list.Items[i]).Id==keep){list.SelectedIndex=i;break;}if(list.SelectedIndex<0&&list.Items.Count>0)list.SelectedIndex=0;}finally{list.EndUpdate();}}finally{populating=false;}QueuePreview();}
  void QueuePreview(){generation++;delay.Stop();var item=list.SelectedItem as Item;ok.Enabled=item!=null;preview.Clear();if(item==null){status.Text="Kein passender Stil.";return;}if(clusters.Length==0){status.Text=Name(item.Id)+" · Noch keine Zitate im Dokument";return;}status.Text=Name(item.Id)+" · Vorschau wird geladen …";delay.Start();}
  void AppendRuns(object value){
   foreach(object o in (System.Collections.IEnumerable)value){var run=(Dictionary<string,object>)o;var format=(Dictionary<string,object>)run["format"];FontStyle flags=FontStyle.Regular;object v;
    if(format.TryGetValue("italic",out v)&&Convert.ToBoolean(v))flags|=FontStyle.Italic;
    if(format.TryGetValue("bold",out v)&&Convert.ToBoolean(v))flags|=FontStyle.Bold;
    if(format.TryGetValue("strike",out v)&&Convert.ToBoolean(v))flags|=FontStyle.Strikeout;
    preview.SelectionStart=preview.TextLength;preview.SelectionLength=0;preview.SelectionColor=Ink;
    int offset=0;if(format.TryGetValue("superscript",out v)&&Convert.ToBoolean(v))offset=4;if(format.TryGetValue("subscript",out v)&&Convert.ToBoolean(v))offset=-3;
    using(var font=new Font(preview.Font,flags)){preview.SelectionFont=font;preview.SelectionCharOffset=offset;preview.AppendText(Convert.ToString(run["text"]));}
   }
   preview.SelectionStart=preview.TextLength;preview.SelectionLength=0;preview.SelectionFont=preview.Font;preview.SelectionCharOffset=0;preview.AppendText(Environment.NewLine+Environment.NewLine);
  }
  void Section(string title){preview.SelectionStart=preview.TextLength;preview.SelectionLength=0;preview.SelectionCharOffset=0;preview.SelectionColor=Muted;using(var font=new Font(preview.Font,FontStyle.Bold)){preview.SelectionFont=font;preview.AppendText(title+Environment.NewLine+Environment.NewLine);}preview.SelectionFont=preview.Font;preview.SelectionColor=Ink;}
  void Preview(){
   var item=list.SelectedItem as Item;if(item==null||clusters.Length==0||closed||running)return;int request=generation;string id=item.Id;running=true;
   System.Threading.ThreadPool.QueueUserWorkItem(delegate(object state){Dictionary<string,object> data=null;string error=null;try{var api=new LocalApi();data=api.Post("/api/word/live/render",new{ids=clusters,style=id,libraryId=libraryId});if(Convert.ToString(data["libraryId"])!=libraryId)throw new Exception("Bibliothek gewechselt.");}catch(Exception e){error=e.Message;}
    try{BeginInvoke((MethodInvoker)delegate{running=false;if(closed)return;if(request!=generation){delay.Stop();Preview();return;}if(error!=null){status.Text="Vorschau nicht verfügbar";preview.Text=error;return;}try{preview.Clear();Section("ZITATIONEN · Dokumentreihenfolge");foreach(object c in (System.Collections.IEnumerable)data["citationClusters"])AppendRuns(((Dictionary<string,object>)c)["runs"]);Section("LITERATURVERZEICHNIS");foreach(object entry in (System.Collections.IEnumerable)data["bibliographyEntries"])AppendRuns(((Dictionary<string,object>)entry)["runs"]);preview.SelectionStart=0;preview.ScrollToCaret();status.Text=Name(id)+" · CSL-Vorschau";}catch(Exception e){status.Text="Vorschau nicht verfügbar";preview.Text=e.Message;}});}catch(InvalidOperationException){}
   });
  }
 }
 internal class StyleManagerDialog:Form {
  readonly LocalApi api; readonly TextBox query=new TextBox{Dock=DockStyle.Fill};
  readonly ListBox online=new ListBox{Dock=DockStyle.Fill,HorizontalScrollbar=true};
  readonly ListBox local=new ListBox{Dock=DockStyle.Fill,HorizontalScrollbar=true};
  readonly Label status=new Label{Dock=DockStyle.Fill,AutoEllipsis=true};
  class Row {public string Id,Title;public bool Builtin;public override string ToString(){return Title;}}
  internal StyleManagerDialog(LocalApi client){
   api=client;Text="DIERS RefHub – Zitierstile verwalten";Size=new Size(850,510);MinimumSize=new Size(650,400);StartPosition=FormStartPosition.CenterParent;Font=new Font("Segoe UI",10);BackColor=Color.White;
   var layout=new TableLayoutPanel{Dock=DockStyle.Fill,ColumnCount=2,RowCount=4,Padding=new Padding(16)};
   layout.ColumnStyles.Add(new ColumnStyle(SizeType.Percent,50));layout.ColumnStyles.Add(new ColumnStyle(SizeType.Percent,50));
   layout.RowStyles.Add(new RowStyle(SizeType.Absolute,32));layout.RowStyles.Add(new RowStyle(SizeType.Absolute,38));layout.RowStyles.Add(new RowStyle(SizeType.Percent,100));layout.RowStyles.Add(new RowStyle(SizeType.Absolute,70));
   layout.Controls.Add(new Label{Text="Online suchen (Journal / Stil)",Dock=DockStyle.Fill},0,0);layout.Controls.Add(new Label{Text="Installierte Zitierstile",Dock=DockStyle.Fill},1,0);
   var top=new TableLayoutPanel{Dock=DockStyle.Fill,ColumnCount=2};top.ColumnStyles.Add(new ColumnStyle(SizeType.Percent,100));top.ColumnStyles.Add(new ColumnStyle(SizeType.Absolute,95));top.Controls.Add(query,0,0);var find=new Button{Text="Suchen",Dock=DockStyle.Fill};top.Controls.Add(find,1,0);layout.Controls.Add(top,0,1);
   var import=new Button{Text="CSL-Datei importieren",Dock=DockStyle.Fill};layout.Controls.Add(import,1,1);layout.Controls.Add(online,0,2);layout.Controls.Add(local,1,2);
   var left=new TableLayoutPanel{Dock=DockStyle.Fill,RowCount=2};left.RowStyles.Add(new RowStyle(SizeType.Absolute,34));left.RowStyles.Add(new RowStyle(SizeType.Percent,100));var download=new Button{Text="Ausgewählten Stil installieren",Dock=DockStyle.Fill};left.Controls.Add(download,0,0);left.Controls.Add(status,0,1);layout.Controls.Add(left,0,3);
   var right=new FlowLayoutPanel{Dock=DockStyle.Fill};var remove=new Button{Text="Aus Liste entfernen",AutoSize=true};var done=new Button{Text="Schließen",AutoSize=true,DialogResult=DialogResult.Cancel};right.Controls.Add(remove);right.Controls.Add(done);layout.Controls.Add(right,1,3);Controls.Add(layout);CancelButton=done;
   find.Click+=(s,e)=>Work(()=>{var data=api.Post("/api/word/styles",new{action="search",q=query.Text});online.Items.Clear();foreach(object o in (System.Collections.IEnumerable)data["results"]){var r=(Dictionary<string,object>)o;online.Items.Add(new Row{Id=Convert.ToString(r["path"]),Title=Convert.ToString(r["title"])});}status.Text=online.Items.Count+" Treffer (max. 100)";});
   query.KeyDown+=(s,e)=>{if(e.KeyCode==Keys.Enter){e.SuppressKeyPress=true;find.PerformClick();}};
   download.Click+=(s,e)=>{var r=online.SelectedItem as Row;if(r!=null)Work(()=>{api.Post("/api/word/styles",new{action="download",path=r.Id});RefreshList();status.Text="Stil installiert.";});};
   import.Click+=(s,e)=>{using(var picker=new OpenFileDialog{Filter="CSL-Stil (*.csl)|*.csl",CheckFileExists=true}){if(picker.ShowDialog(this)!=DialogResult.OK)return;Work(()=>{if(new FileInfo(picker.FileName).Length>2000000)throw new Exception("CSL-Datei zu groß.");api.Post("/api/word/styles",new{action="import",content=Convert.ToBase64String(File.ReadAllBytes(picker.FileName))});RefreshList();status.Text="Stil importiert.";});}};
   remove.Click+=(s,e)=>{var r=local.SelectedItem as Row;if(r==null||r.Builtin)return;if(MessageBox.Show(this,"Stil aus der Auswahlliste entfernen? Bestehende Dokumente bleiben aktualisierbar.","RefHub",MessageBoxButtons.YesNo)!=DialogResult.Yes)return;Work(()=>{api.Post("/api/word/styles",new{action="remove",id=r.Id});RefreshList();status.Text="Stil ausgeblendet.";});};
   RefreshList();
  }
  void Work(Action action){try{UseWaitCursor=true;action();}catch(Exception e){status.Text="Aktion fehlgeschlagen";MessageBox.Show(this,e.Message,"RefHub");}finally{UseWaitCursor=false;}}
  void RefreshList(){var data=api.Post("/api/word/styles",new{action="list"});local.Items.Clear();foreach(object o in (System.Collections.IEnumerable)data["styles"]){var r=(Dictionary<string,object>)o;if(Convert.ToBoolean(r["hidden"]))continue;local.Items.Add(new Row{Id=Convert.ToString(r["id"]),Title=Convert.ToString(r["title"]),Builtin=Convert.ToBoolean(r["builtin"])});}}
 }

}
