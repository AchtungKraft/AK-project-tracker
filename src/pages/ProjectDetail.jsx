import React, { useState, useEffect, useMemo } from "react";
import { base44 } from "@/api/base44Client";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Menu, LayoutGrid, ListChecks, Layers, BookOpen, Users, Loader2, Edit2, Package, Truck, FileText, MapPin, Clock } from "lucide-react";
import EditProjectModal from "../components/dashboard/EditProjectModal";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useNavigate, useLocation } from "react-router-dom";
import { createPageUrl } from "@/utils";
import { useIsMobile } from "@/components/mobile/useIsMobile";

import ProjectOverview from "../components/project/ProjectOverview";
import ProjectTasks from "../components/project/ProjectTasks";
import ProjectJournal from "../components/project/ProjectJournal";
import ProjectClientPortal from "../components/project/ProjectClientPortal";
import ProjectPurchaseOrders from "../components/project/ProjectPurchaseOrders";
import ProjectServicesSection from "../components/supply/ProjectServicesSection";
import ProjectPagesTab from "../components/clientpages/ProjectPagesTab";
import ProjectStorageView from "../components/project/ProjectStorageView";
import ProjectLaborSummary from "../components/project/ProjectLaborSummary";
import ProjectFinancialsTab from "@/components/project/financials/ProjectFinancialsTab";
import { useAuth } from "@/lib/AuthContext";
import { DollarSign } from "lucide-react";

// Stable query defaults for reference data (rarely changes)
const REF_DATA_OPTS = { staleTime: 60000, gcTime: 300000, retry: 1, refetchOnWindowFocus: false, refetchOnReconnect: false };
// Stable query defaults for project-scoped data
const PROJECT_DATA_OPTS = { staleTime: 30000, gcTime: 120000, retry: 1, refetchOnWindowFocus: false, refetchOnReconnect: false };

export default function ProjectDetail() {
  const navigate = useNavigate();
  const location = useLocation();
  const isMobile = useIsMobile();
  const { user: authUser } = useAuth();
  const isAdmin = authUser?.role === 'admin';
  const urlParams = useMemo(() => new URLSearchParams(location.search), [location.search]);
  const projectId = urlParams.get('id');
  const tabParam = urlParams.get('tab') || 'overview';
  const fromPage = urlParams.get('from');
  const fromTab = urlParams.get('fromTab');
  const [activeTab, setActiveTab] = useState(tabParam);
  const [showEditModal, setShowEditModal] = useState(false);

  // Push tab changes to URL so browser Back/Forward works
  const handleTabChange = (newTab) => {
    setActiveTab(newTab);
    const params = new URLSearchParams(location.search);
    if (newTab === 'overview') {
      params.delete('tab');
    } else {
      params.set('tab', newTab);
    }
    const newUrl = `${location.pathname}?${params.toString()}`;
    window.history.pushState({}, '', newUrl);
  };

  const handleBack = () => {
    if (window.history.length > 1) {
      navigate(-1);
    } else if (fromPage === 'hub') {
      navigate(createPageUrl("ClientPortalHub") + (fromTab ? `?tab=${fromTab}` : ''));
    } else {
      navigate(createPageUrl("Dashboard"));
    }
  };

  // Sync tab state from URL on mount and when URL params change
  useEffect(() => {
    const newTab = urlParams.get('tab') || 'overview';
    setActiveTab(newTab);
  }, [urlParams]);

  // Handle browser Back/Forward for tab changes pushed via pushState
  useEffect(() => {
    const onPopState = () => {
      const params = new URLSearchParams(window.location.search);
      setActiveTab(params.get('tab') || 'overview');
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const { data: project, isLoading } = useQuery({
    queryKey: ['project', projectId],
    queryFn: () => base44.entities.Project.filter({ id: projectId }),
    select: (data) => data[0],
    enabled: !!projectId,
    staleTime: 30000,
    retry: 1,
    refetchOnWindowFocus: false,
  });

  // Reference data — shared across all tabs, long staleTime
  const { data: statuses = [] } = useQuery({
    queryKey: ['statuses'],
    queryFn: () => base44.entities.StatusList.list(),
    ...REF_DATA_OPTS,
  });

  const { data: projectTypes = [] } = useQuery({
    queryKey: ['projectTypes'],
    queryFn: () => base44.entities.ProjectType.list(),
    ...REF_DATA_OPTS,
  });

  const { data: categories = [] } = useQuery({
    queryKey: ['taskCategories'],
    queryFn: () => base44.entities.TaskCategory.list(),
    ...REF_DATA_OPTS,
  });

  const { data: teamMembers = [] } = useQuery({
    queryKey: ['teamMembers'],
    queryFn: () => base44.entities.TeamMember.list(),
    ...REF_DATA_OPTS,
  });

  // Task data — only fetch when on overview, tasks, or hours tab
  const needsTaskData = activeTab === 'overview' || activeTab === 'tasks' || activeTab === 'hours';
  const { data: projectTasks = [] } = useQuery({
    queryKey: ['projectTasks', projectId],
    queryFn: () => base44.entities.Task.filter({ project_id: projectId }),
    enabled: !!projectId && needsTaskData,
    ...PROJECT_DATA_OPTS,
  });

  const { data: projectBuckets = [] } = useQuery({
    queryKey: ['projectBuckets', projectId],
    queryFn: () => base44.entities.ProjectKanbanBucket.filter({ project_id: projectId }),
    enabled: !!projectId && needsTaskData,
    ...PROJECT_DATA_OPTS,
  });

  // Scope task comments to this project — stable key using projectId only
  const projectTaskIds = useMemo(() => projectTasks.map(t => t.id), [projectTasks]);
  const { data: allTaskComments = [] } = useQuery({
    queryKey: ['projectTaskComments', projectId],
    queryFn: () => projectTaskIds.length > 0
      ? base44.entities.TaskComment.filter({ task_id: { $in: projectTaskIds } })
      : Promise.resolve([]),
    enabled: !!projectId && needsTaskData && projectTaskIds.length > 0,
    ...PROJECT_DATA_OPTS,
  });

  // Journal data — only fetch when on journal tab
  const { data: journalEntries = [] } = useQuery({
    queryKey: ['journalEntries', projectId],
    queryFn: () => base44.entities.JournalEntry.filter({ project_id: projectId }),
    enabled: !!projectId && activeTab === 'journal',
    ...PROJECT_DATA_OPTS,
  });

  // Memoized comment count map
  const commentCountByTaskId = useMemo(() => {
    const map = {};
    allTaskComments.forEach(comment => {
      map[comment.task_id] = (map[comment.task_id] || 0) + 1;
    });
    return map;
  }, [allTaskComments]);

  // Shared data object to pass to child components
  // NOTE: Use 'tasks' as key - ProjectOverview expects this name
  const sharedData = {
    statuses,
    projectTypes,
    categories,
    teamMembers,
    tasks: projectTasks, // ProjectOverview expects 'tasks', not 'projectTasks'
    projectTasks, // Keep for backward compatibility with other components
    projectBuckets,
    journalEntries,
    commentCountByTaskId,
  };

  if (!projectId) {
    return (
      <div className="min-h-screen flex items-center justify-center text-white">
        No project ID provided
      </div>);

  }

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-white">
        Loading...
      </div>);

  }

  if (!project) {
    return (
      <div className="min-h-screen flex items-center justify-center text-white">
        Project not found
      </div>);

  }

  return (
    <div className={`min-h-screen bg-gradient-to-br from-gray-900 via-gray-800 to-black ${isMobile ? 'p-2' : 'p-4 md:p-8'}`}>
      <div className={`max-w-7xl mx-auto ${isMobile ? 'space-y-3' : 'space-y-6'}`}>
        {/* Compact Mobile Header */}
        <div className={`flex items-center justify-between ${isMobile ? 'gap-2' : ''}`}>
          <div className={`flex items-center ${isMobile ? 'gap-2 flex-1 min-w-0' : 'gap-4'}`}>
            <Button
              variant="outline"
              size="icon"
              onClick={handleBack}
              className={`border-gray-700 text-white shrink-0 ${isMobile ? 'h-9 w-9' : ''}`}
            >
              <ArrowLeft className={isMobile ? 'w-4 h-4' : 'w-4 h-4'} />
            </Button>
            <div className={isMobile ? 'min-w-0 flex-1' : ''}>
              <h1 className={`font-bold text-white ${isMobile ? 'text-lg truncate' : 'text-2xl md:text-3xl'}`}>{project.name}</h1>
              <p className={`text-gray-400 ${isMobile ? 'text-xs truncate' : ''}`}>{project.client_name || 'No client'}</p>
            </div>
          </div>
          <Button
            variant="outline"
            onClick={() => setShowEditModal(true)}
            className={`border-gray-700 text-white shrink-0 ${isMobile ? 'h-9 px-2 gap-1' : 'gap-2'}`}
          >
            <Edit2 className={isMobile ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
            {!isMobile && 'Edit Project'}
          </Button>
        </div>

        <Tabs value={activeTab} onValueChange={handleTabChange} className="w-full">
          {/* Desktop Tabs */}
          <TabsList className="hidden md:flex bg-black/40 border border-gray-700 p-1 h-auto">
            <TabsTrigger 
              value="overview" 
              className="data-[state=active]:bg-red-600 data-[state=active]:text-white text-gray-300 gap-2"
            >
              <LayoutGrid className="w-4 h-4" />
              Overview
            </TabsTrigger>
            <TabsTrigger 
              value="journal"
              className="data-[state=active]:bg-red-600 data-[state=active]:text-white text-gray-300 gap-2"
            >
              <BookOpen className="w-4 h-4" />
              Journal
            </TabsTrigger>
            <TabsTrigger 
              value="clientportal"
              className="data-[state=active]:bg-red-600 data-[state=active]:text-white text-gray-300 gap-2"
            >
              <Users className="w-4 h-4" />
              Client Portal
            </TabsTrigger>
            <TabsTrigger 
              value="supply"
              className="data-[state=active]:bg-red-600 data-[state=active]:text-white text-gray-300 gap-2"
              onClick={(e) => {
                e.preventDefault();
                navigate(createPageUrl("ProjectSupplyManager") + `?project_id=${projectId}`);
              }}
            >
              <Layers className="w-4 h-4" />
              Supply
            </TabsTrigger>
            <TabsTrigger 
              value="services"
              className="data-[state=active]:bg-red-600 data-[state=active]:text-white text-gray-300 gap-2"
            >
              <Truck className="w-4 h-4" />
              Services
            </TabsTrigger>
            <TabsTrigger 
              value="purchaseorders"
              className="data-[state=active]:bg-red-600 data-[state=active]:text-white text-gray-300 gap-2"
            >
              <Package className="w-4 h-4" />
              POs
            </TabsTrigger>
            <TabsTrigger 
              value="pages"
              className="data-[state=active]:bg-red-600 data-[state=active]:text-white text-gray-300 gap-2"
            >
              <FileText className="w-4 h-4" />
              Pages
            </TabsTrigger>
            <TabsTrigger 
              value="storage"
              className="data-[state=active]:bg-red-600 data-[state=active]:text-white text-gray-300 gap-2"
            >
              <MapPin className="w-4 h-4" />
              Storage
            </TabsTrigger>
            <TabsTrigger 
              value="hours"
              className="data-[state=active]:bg-red-600 data-[state=active]:text-white text-gray-300 gap-2"
            >
              <Clock className="w-4 h-4" />
              Hours
            </TabsTrigger>
            {isAdmin && (
              <TabsTrigger 
                value="financials"
                className="data-[state=active]:bg-red-600 data-[state=active]:text-white text-gray-300 gap-2"
              >
                <DollarSign className="w-4 h-4" />
                Financials
              </TabsTrigger>
            )}
          </TabsList>

          {/* Mobile Hamburger Menu */}
          <div className="md:hidden">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" className="w-full justify-between border-gray-700 text-white bg-black/40">
                  <span className="flex items-center gap-2">
                    {activeTab === 'overview' && <><LayoutGrid className="w-4 h-4" /> Overview</>}
                    {activeTab === 'tasks' && <><ListChecks className="w-4 h-4" /> Tasks</>}
                    {activeTab === 'supply' && <><Layers className="w-4 h-4" /> Supply</>}
                    {activeTab === 'journal' && <><BookOpen className="w-4 h-4" /> Journal</>}
                    {activeTab === 'clientportal' && <><Users className="w-4 h-4" /> Client Portal</>}
                    {activeTab === 'purchaseorders' && <><Package className="w-4 h-4" /> Purchase Orders</>}
                    {activeTab === 'pages' && <><FileText className="w-4 h-4" /> Pages</>}
                    {activeTab === 'storage' && <><MapPin className="w-4 h-4" /> Storage</>}
                    {activeTab === 'hours' && <><Clock className="w-4 h-4" /> Hours</>}
                    {activeTab === 'financials' && <><DollarSign className="w-4 h-4" /> Financials</>}
                  </span>
                  <Menu className="w-4 h-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent className="w-56 bg-gray-900 border-gray-700">
                <DropdownMenuItem 
                  onClick={() => handleTabChange('overview')}
                  className={`gap-2 ${activeTab === 'overview' ? 'bg-red-600 text-white' : 'text-gray-300'}`}
                >
                  <LayoutGrid className="w-4 h-4" /> Overview
                </DropdownMenuItem>
                <DropdownMenuItem 
                  onClick={() => handleTabChange('journal')}
                  className={`gap-2 ${activeTab === 'journal' ? 'bg-red-600 text-white' : 'text-gray-300'}`}
                >
                  <BookOpen className="w-4 h-4" /> Journal
                </DropdownMenuItem>
                <DropdownMenuItem 
                  onClick={() => handleTabChange('clientportal')}
                  className={`gap-2 ${activeTab === 'clientportal' ? 'bg-red-600 text-white' : 'text-gray-300'}`}
                >
                  <Users className="w-4 h-4" /> Client Portal
                </DropdownMenuItem>
                <DropdownMenuItem 
                  onClick={() => navigate(createPageUrl("ProjectSupplyManager") + `?project_id=${projectId}`)}
                  className="gap-2 text-gray-300"
                >
                  <Layers className="w-4 h-4" /> Supply
                </DropdownMenuItem>
                <DropdownMenuItem 
                  onClick={() => handleTabChange('services')}
                  className={`gap-2 ${activeTab === 'services' ? 'bg-red-600 text-white' : 'text-gray-300'}`}
                >
                  <Truck className="w-4 h-4" /> Services
                </DropdownMenuItem>
                <DropdownMenuItem 
                  onClick={() => handleTabChange('purchaseorders')}
                  className={`gap-2 ${activeTab === 'purchaseorders' ? 'bg-red-600 text-white' : 'text-gray-300'}`}
                >
                  <Package className="w-4 h-4" /> POs
                </DropdownMenuItem>
                <DropdownMenuItem 
                   onClick={() => handleTabChange('pages')}
                   className={`gap-2 ${activeTab === 'pages' ? 'bg-red-600 text-white' : 'text-gray-300'}`}
                 >
                   <FileText className="w-4 h-4" /> Pages
                 </DropdownMenuItem>
                 <DropdownMenuItem 
                   onClick={() => handleTabChange('storage')}
                   className={`gap-2 ${activeTab === 'storage' ? 'bg-red-600 text-white' : 'text-gray-300'}`}
                 >
                   <MapPin className="w-4 h-4" /> Storage
                 </DropdownMenuItem>
                 <DropdownMenuItem 
                   onClick={() => handleTabChange('hours')}
                   className={`gap-2 ${activeTab === 'hours' ? 'bg-red-600 text-white' : 'text-gray-300'}`}
                 >
                   <Clock className="w-4 h-4" /> Hours
                 </DropdownMenuItem>
                 {isAdmin && (
                   <DropdownMenuItem 
                     onClick={() => handleTabChange('financials')}
                     className={`gap-2 ${activeTab === 'financials' ? 'bg-red-600 text-white' : 'text-gray-300'}`}
                   >
                     <DollarSign className="w-4 h-4" /> Financials
                   </DropdownMenuItem>
                 )}
                </DropdownMenuContent>
            </DropdownMenu>
          </div>

          <TabsContent value="overview" className={isMobile ? 'mt-3' : 'mt-6'}>
            <ProjectOverview project={project} projectId={projectId} sharedData={sharedData} onNavigateToHours={() => handleTabChange('hours')} />
          </TabsContent>

          <TabsContent value="tasks" className={isMobile ? 'mt-3' : 'mt-6'}>
            <ProjectTasks projectId={projectId} sharedData={sharedData} />
          </TabsContent>

          <TabsContent value="journal" className={isMobile ? 'mt-3' : 'mt-6'}>
            <ProjectJournal projectId={projectId} />
          </TabsContent>

          <TabsContent value="clientportal" className={isMobile ? 'mt-3' : 'mt-6'}>
            <ProjectClientPortal projectId={projectId} />
          </TabsContent>

          <TabsContent value="purchaseorders" className={isMobile ? 'mt-3' : 'mt-6'}>
            <ProjectPurchaseOrders projectId={projectId} />
          </TabsContent>

          <TabsContent value="pages" className={isMobile ? 'mt-3' : 'mt-6'}>
            <ProjectPagesTab projectId={projectId} />
          </TabsContent>

          <TabsContent value="services" className={isMobile ? 'mt-3' : 'mt-6'}>
            <ProjectServicesSection projectId={projectId} projectName={project?.name} />
          </TabsContent>

          <TabsContent value="storage" className={isMobile ? 'mt-3' : 'mt-6'}>
            <Button variant="outline" className="mb-3" onClick={() => navigate("/storage?view=contents&project_id="+encodeURIComponent(projectId))}>Browse documented project contents</Button>
            <ProjectStorageView projectId={projectId} projectName={project?.name} />
          </TabsContent>

          <TabsContent value="hours" className={isMobile ? 'mt-3' : 'mt-6'}>
            <Card className="bg-black/40 backdrop-blur-xl border border-red-900/30">
              <CardHeader className="border-b border-red-900/30 p-4">
                <CardTitle className="text-white text-base flex items-center gap-2">
                  <Clock className="w-4 h-4 text-gray-400" />
                  Hours Report
                </CardTitle>
              </CardHeader>
              <CardContent className="p-4">
                <ProjectLaborSummary
                  project={project}
                  projectId={projectId}
                  tasks={projectTasks}
                  buckets={projectBuckets}
                  teamMembers={teamMembers}
                  categories={categories}
                />
              </CardContent>
            </Card>
          </TabsContent>

          {isAdmin && (
            <TabsContent value="financials" className={isMobile ? 'mt-3' : 'mt-6'}>
              {activeTab === 'financials' && <ProjectFinancialsTab projectId={projectId} />}
            </TabsContent>
          )}
        </Tabs>
      </div>

      {showEditModal && (
        <EditProjectModal
          project={project}
          onClose={() => setShowEditModal(false)}
        />
      )}
    </div>);

}